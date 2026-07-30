import React, {
  useCallback,
  useEffect,
  useState,
} from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  Button,
  Card,
  Field,
  colors,
} from '../UI';
import { supabase } from '../../lib/supabase';

export type RecipeStep = {
  id: string;
  recipe_id: string;
  step_number: number;
  instruction: string;
  created_at: string;
};

type CookingStepEditorProps = {
  recipeId: string;
  canEdit: boolean;
};

export function CookingStepEditor({
  recipeId,
  canEdit,
}: CookingStepEditorProps) {
  const [steps, setSteps] = useState<RecipeStep[]>([]);
  const [instruction, setInstruction] = useState('');
  const [editingStep, setEditingStep] =
    useState<RecipeStep | null>(null);

  const [showEditor, setShowEditor] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingStepId, setDeletingStepId] =
    useState<string | null>(null);
  const [movingStepId, setMovingStepId] =
    useState<string | null>(null);

  const loadSteps = useCallback(async () => {
    const { data, error } = await supabase
      .from('recipe_steps')
      .select(
        'id, recipe_id, step_number, instruction, created_at',
      )
      .eq('recipe_id', recipeId)
      .order('step_number', {
        ascending: true,
      });

    if (error) {
      Alert.alert(
        'Unable to load cooking steps',
        error.message,
      );
      setLoading(false);
      return;
    }

    setSteps((data ?? []) as RecipeStep[]);
    setLoading(false);
  }, [recipeId]);

  useEffect(() => {
    void loadSteps();
  }, [loadSteps]);

  useEffect(() => {
    const channel = supabase
      .channel(`cooking-steps-${recipeId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'recipe_steps',
          filter: `recipe_id=eq.${recipeId}`,
        },
        () => {
          void loadSteps();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [recipeId, loadSteps]);

  function resetEditor() {
    setInstruction('');
    setEditingStep(null);
    setShowEditor(false);
  }

  function beginAddStep() {
    setInstruction('');
    setEditingStep(null);
    setShowEditor(true);
  }

  function beginEditStep(step: RecipeStep) {
    setInstruction(step.instruction);
    setEditingStep(step);
    setShowEditor(true);
  }

  async function saveStep() {
    const cleanInstruction = instruction.trim();

    if (!cleanInstruction) {
      Alert.alert(
        'Instruction required',
        'Enter the cooking instruction for this step.',
      );
      return;
    }

    if (!canEdit) {
      Alert.alert(
        'Editing unavailable',
        'Only members of this family can edit this recipe.',
      );
      return;
    }

    try {
      setSaving(true);

      if (editingStep) {
        const { error } = await supabase
          .from('recipe_steps')
          .update({
            instruction: cleanInstruction,
          })
          .eq('id', editingStep.id);

        if (error) {
          Alert.alert(
            'Unable to update step',
            error.message,
          );
          return;
        }
      } else {
        const nextStepNumber =
          steps.length === 0
            ? 1
            : Math.max(
                ...steps.map(
                  (step) => step.step_number,
                ),
              ) + 1;

        const { error } = await supabase
          .from('recipe_steps')
          .insert({
            recipe_id: recipeId,
            step_number: nextStepNumber,
            instruction: cleanInstruction,
          });

        if (error) {
          Alert.alert(
            'Unable to add step',
            error.message,
          );
          return;
        }
      }

      resetEditor();
      await loadSteps();
    } catch {
      Alert.alert(
        'Connection problem',
        'MealSwipe could not save this cooking step.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function renumberSteps(
    remainingSteps: RecipeStep[],
  ) {
    for (
      let index = 0;
      index < remainingSteps.length;
      index += 1
    ) {
      const currentStep = remainingSteps[index];

      if (!currentStep) {
        continue;
      }

      const correctStepNumber = index + 1;

      if (
        currentStep.step_number !==
        correctStepNumber
      ) {
        const { error } = await supabase
          .from('recipe_steps')
          .update({
            step_number: correctStepNumber,
          })
          .eq('id', currentStep.id);

        if (error) {
          throw new Error(error.message);
        }
      }
    }
  }

  async function deleteStep(step: RecipeStep) {
    try {
      setDeletingStepId(step.id);

      const { error } = await supabase
        .from('recipe_steps')
        .delete()
        .eq('id', step.id);

      if (error) {
        Alert.alert(
          'Unable to delete step',
          error.message,
        );
        return;
      }

      const remainingSteps = steps
        .filter(
          (currentStep) =>
            currentStep.id !== step.id,
        )
        .sort(
          (firstStep, secondStep) =>
            firstStep.step_number -
            secondStep.step_number,
        );

      await renumberSteps(remainingSteps);
      await loadSteps();
    } catch (error) {
      Alert.alert(
        'Unable to update step numbers',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not update the steps.',
      );
    } finally {
      setDeletingStepId(null);
    }
  }

  function confirmDeleteStep(step: RecipeStep) {
    Alert.alert(
      `Delete step ${step.step_number}?`,
      'The remaining cooking steps will be renumbered automatically.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteStep(step);
          },
        },
      ],
    );
  }

  async function moveStep(
    step: RecipeStep,
    direction: 'up' | 'down',
  ) {
    const currentIndex = steps.findIndex(
      (currentStep) =>
        currentStep.id === step.id,
    );

    const targetIndex =
      direction === 'up'
        ? currentIndex - 1
        : currentIndex + 1;

    if (
      currentIndex < 0 ||
      targetIndex < 0 ||
      targetIndex >= steps.length
    ) {
      return;
    }

    const targetStep = steps[targetIndex];

    if (!targetStep) {
      return;
    }

    try {
      setMovingStepId(step.id);

      const temporaryStepNumber = 10000;

      const firstUpdate = await supabase
        .from('recipe_steps')
        .update({
          step_number: temporaryStepNumber,
        })
        .eq('id', step.id);

      if (firstUpdate.error) {
        throw new Error(firstUpdate.error.message);
      }

      const secondUpdate = await supabase
        .from('recipe_steps')
        .update({
          step_number: step.step_number,
        })
        .eq('id', targetStep.id);

      if (secondUpdate.error) {
        throw new Error(secondUpdate.error.message);
      }

      const thirdUpdate = await supabase
        .from('recipe_steps')
        .update({
          step_number: targetStep.step_number,
        })
        .eq('id', step.id);

      if (thirdUpdate.error) {
        throw new Error(thirdUpdate.error.message);
      }

      await loadSteps();
    } catch (error) {
      Alert.alert(
        'Unable to reorder steps',
        error instanceof Error
          ? error.message
          : 'MealSwipe could not reorder these steps.',
      );

      await loadSteps();
    } finally {
      setMovingStepId(null);
    }
  }

  if (loading) {
    return (
      <Card>
        <Text style={styles.loadingText}>
          Loading cooking instructions…
        </Text>
      </Card>
    );
  }

  return (
    <>
      {canEdit ? (
        <Button
          title={
            showEditor
              ? 'Close step editor'
              : 'Add cooking step'
          }
          kind={
            showEditor
              ? 'secondary'
              : undefined
          }
          onPress={() => {
            if (showEditor) {
              resetEditor();
            } else {
              beginAddStep();
            }
          }}
        />
      ) : null}

      {showEditor && canEdit ? (
        <Card>
          <Text style={styles.editorTitle}>
            {editingStep
              ? `Edit step ${editingStep.step_number}`
              : `Add step ${steps.length + 1}`}
          </Text>

          <Text style={styles.editorHelp}>
            Write one clear cooking instruction for
            this step.
          </Text>

          <Field
            placeholder="Example: Heat a pot over medium heat."
            value={instruction}
            onChangeText={setInstruction}
            multiline
            editable={!saving}
          />

          <Button
            title={
              saving
                ? 'Saving step…'
                : editingStep
                  ? 'Save changes'
                  : 'Save cooking step'
            }
            onPress={saveStep}
            disabled={saving}
          />

          {editingStep ? (
            <Button
              title="Cancel editing"
              kind="secondary"
              onPress={resetEditor}
              disabled={saving}
            />
          ) : null}
        </Card>
      ) : null}

      {steps.length === 0 ? (
        <Card>
          <Text style={styles.emptyTitle}>
            No cooking instructions yet
          </Text>

          <Text style={styles.emptyText}>
            Tap Add cooking step to write the first
            instruction.
          </Text>
        </Card>
      ) : (
        <Card>
          {steps.map((step, index) => {
            const isFirst = index === 0;
            const isLast =
              index === steps.length - 1;
            const isMoving =
              movingStepId === step.id;

            return (
              <View
                key={step.id}
                style={[
                  styles.stepRow,
                  !isLast
                    ? styles.stepRowBorder
                    : undefined,
                ]}
              >
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>
                    {step.step_number}
                  </Text>
                </View>

                <View style={styles.stepContent}>
                  <Text style={styles.stepText}>
                    {step.instruction}
                  </Text>

                  {canEdit ? (
                    <View style={styles.actionRow}>
                      <Pressable
                        style={styles.actionButton}
                        onPress={() =>
                          beginEditStep(step)
                        }
                        disabled={isMoving}
                      >
                        <Text style={styles.actionText}>
                          Edit
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.actionButton,
                          isFirst || isMoving
                            ? styles.disabledButton
                            : undefined,
                        ]}
                        disabled={isFirst || isMoving}
                        onPress={() => {
                          void moveStep(step, 'up');
                        }}
                      >
                        <Text
                          style={[
                            styles.actionText,
                            isFirst || isMoving
                              ? styles.disabledText
                              : undefined,
                          ]}
                        >
                          {isMoving
                            ? 'Moving…'
                            : 'Move up'}
                        </Text>
                      </Pressable>

                      <Pressable
                        style={[
                          styles.actionButton,
                          isLast || isMoving
                            ? styles.disabledButton
                            : undefined,
                        ]}
                        disabled={isLast || isMoving}
                        onPress={() => {
                          void moveStep(step, 'down');
                        }}
                      >
                        <Text
                          style={[
                            styles.actionText,
                            isLast || isMoving
                              ? styles.disabledText
                              : undefined,
                          ]}
                        >
                          {isMoving
                            ? 'Moving…'
                            : 'Move down'}
                        </Text>
                      </Pressable>

                      <Pressable
                        style={styles.actionButton}
                        disabled={
                          deletingStepId === step.id ||
                          isMoving
                        }
                        onPress={() =>
                          confirmDeleteStep(step)
                        }
                      >
                        <Text style={styles.deleteText}>
                          {deletingStepId === step.id
                            ? 'Deleting…'
                            : 'Delete'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  loadingText: {
    color: colors.muted,
    fontSize: 14,
    textAlign: 'center',
  },
  editorTitle: {
    color: '#111827',
    fontSize: 20,
    fontWeight: '900',
  },
  editorHelp: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
    marginBottom: 14,
  },
  emptyTitle: {
    color: '#111827',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 5,
  },
  emptyText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
  },
  stepRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  stepNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF0EB',
    marginRight: 12,
  },
  stepNumberText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '900',
  },
  stepContent: {
    flex: 1,
  },
  stepText: {
    color: '#111827',
    fontSize: 16,
    lineHeight: 23,
    paddingTop: 5,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  actionButton: {
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  actionText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '900',
  },
  deleteText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '900',
  },
  disabledButton: {
    opacity: 0.4,
  },
  disabledText: {
    color: colors.muted,
  },
});