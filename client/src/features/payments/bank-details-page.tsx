import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import * as z from 'zod';
import { FormAlert } from '@/components/shared/form-alert';
import { PageHeader } from '@/components/shared/page-header';
import { ErrorState } from '@/components/shared/states';
import { TextField } from '@/components/shared/text-field';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDesigns } from '@/features/designs/api';
import { useFormMutation } from '@/lib/api/use-form-mutation';
import { saveBankDetails, useApplyBankDetails, useBankDetails, type BankDetails } from './api';

const text = (max: number) => z.string().trim().max(max, `Use at most ${max} characters`);
const schema = z.object({
  currency: text(10).min(1, 'Enter a currency'),
  bankName: text(100),
  accountTitle: text(100),
  accountNumber: text(50),
  iban: text(50),
  voucherDesignId: z.string(),
});

export function BankDetailsPage() {
  const details = useBankDetails();
  return (
    <>
      <PageHeader title="Bank details" description="Printed on payment vouchers, so people know where to pay." />
      {details.data && <BankDetailsForm details={details.data} />}
      {details.isPending && <Skeleton className="h-80 max-w-2xl" />}
      {details.isLoadingError && <ErrorState error={details.error} onRetry={() => void details.refetch()} />}
    </>
  );
}

const toValues = (details: BankDetails) => ({ ...details, voucherDesignId: details.voucherDesignId ?? '' });

function BankDetailsForm({ details }: { details: BankDetails }) {
  const apply = useApplyBankDetails();
  const { data: designs } = useDesigns();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: toValues(details) });
  const { errors, isDirty } = form.formState;
  const save = useFormMutation({
    form,
    mutationFn: (values) => saveBankDetails({ ...values, voucherDesignId: values.voucherDesignId || null }),
    onSuccess: (saved) => {
      apply(saved);
      form.reset(toValues(saved));
      toast.success('Bank details saved');
    },
  });

  return (
    <form noValidate onSubmit={save.submit} className="bg-card max-w-2xl rounded-lg border p-4">
      <FieldGroup className="gap-4">
        <FormAlert error={save.formError} />
        <TextField
          label="Currency"
          hint="Written before amounts, such as Rs. or USD."
          error={errors.currency}
          registration={form.register('currency')}
        />
        <TextField label="Bank" error={errors.bankName} registration={form.register('bankName')} />
        <TextField label="Account title" error={errors.accountTitle} registration={form.register('accountTitle')} />
        <TextField label="Account number" error={errors.accountNumber} registration={form.register('accountNumber')} />
        <TextField label="IBAN" error={errors.iban} registration={form.register('iban')} />
        {designs && (
          <Field>
            <FieldLabel htmlFor="voucherDesignId">Voucher design</FieldLabel>
            <NativeSelect id="voucherDesignId" className="w-full" {...form.register('voucherDesignId')}>
              <NativeSelectOption value="">The first voucher design</NativeSelectOption>
              {designs
                .filter(({ kind }) => kind === 'VOUCHER')
                .map(({ id, name }) => (
                  <NativeSelectOption key={id} value={id}>
                    {name}
                  </NativeSelectOption>
                ))}
            </NativeSelect>
            <FieldDescription>You can import your own under Designs.</FieldDescription>
          </Field>
        )}
        <div>
          <Button type="submit" disabled={!isDirty || save.isPending}>
            {save.isPending ? 'Saving…' : 'Save bank details'}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
