import { useMutation } from '@tanstack/react-query';
import { get, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form';
import { toApiError } from './client';

type Options<Values extends FieldValues, Result> = {
  form: UseFormReturn<Values>;
  mutationFn: (values: Values) => Promise<Result>;
  onSuccess: (result: Result) => unknown;
};

/**
 * Saves a form. Errors the API reports for a field appear under that field;
 * anything else is returned as `formError`.
 */
export function useFormMutation<Values extends FieldValues, Result>(options: Options<Values, Result>) {
  const { form, mutationFn, onSuccess } = options;
  // Names can be nested, such as "customFields.host"
  const hasField = (name: string) => get(form.getValues(), name) !== undefined;
  const mutation = useMutation({
    mutationFn,
    onSuccess,
    onError: (cause) => {
      const { fields } = toApiError(cause);
      for (const [name, [message]] of Object.entries(fields)) {
        if (hasField(name)) form.setError(name as Path<Values>, { message });
      }
    },
    meta: { handlesError: true },
  });

  const fields = mutation.error ? Object.keys(toApiError(mutation.error).fields) : [];
  const isShownOnField = fields.length > 0 && fields.every(hasField);
  return {
    submit: form.handleSubmit((values) => mutation.mutate(values)),
    isPending: mutation.isPending,
    formError: isShownOnField ? null : mutation.error,
  };
}
