"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import { changeDestinationSchema } from "@/lib/validations/qrCode";
import { useChangeQrDestination } from "@/services/qrCodes/qrCodeMutation";
import { TQrCode } from "@/types/qrCode";
import { showToast } from "@/utils/defaultToastOptions";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";
import DestinationFields, { TDestinationFormValues } from "./DestinationFields";
import { getServerFieldErrors } from "./fieldErrors";

type Props = {
  qr: TQrCode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export default function ChangeDestinationDialog({ qr, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const { mutate: changeDestination, isPending } = useChangeQrDestination();
  const current = qr.currentDestination;
  const nextVersion = (current?.version ?? 0) + 1;

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<TDestinationFormValues>({
    resolver: zodResolver(changeDestinationSchema),
    values: {
      destinationUrl: current?.url ?? "",
      label: "",
      addUtm: current?.addUtm ?? true,
      utmSource: current?.utmSource ?? "",
      utmMedium: current?.utmMedium ?? "",
      utmCampaign: "",
    },
  });

  const onSubmit = (values: TDestinationFormValues) => {
    changeDestination(
      {
        id: qr.id,
        payload: {
          destinationUrl: values.destinationUrl,
          label: values.label || undefined,
          addUtm: values.addUtm,
          utmSource: values.utmSource || undefined,
          utmMedium: values.utmMedium || undefined,
          utmCampaign: values.utmCampaign || undefined,
        },
      },
      {
        onSuccess: () => {
          showToast("success", `Destination changed (now v${nextVersion})`);
          queryClient.invalidateQueries({ queryKey: ["qr-codes"] });
          queryClient.invalidateQueries({ queryKey: ["qr-code", qr.id] });
          queryClient.invalidateQueries({ queryKey: ["qr-code-stats", qr.id] });
          reset();
          onOpenChange(false);
        },
        onError: (error) => {
          Object.entries(getServerFieldErrors(error)).forEach(([key, message]) =>
            setError(key as keyof TDestinationFormValues, { message }),
          );
          showToast("error", getAxiosErrorMessage(error));
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-dashboardBarBackground rounded-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-medium text-green">
            Change destination
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <p className="text-lightBlack">
            The printed QR code stays the same. Scans go to the new URL from now on.
            The current URL (v{current?.version ?? "-"}) and its scans are kept in the history
            as a separate period. This creates <b>v{nextVersion}</b>.
          </p>
          <DestinationFields
            control={control}
            errors={errors}
            campaignPlaceholder={`${qr.slug}-v${nextVersion}`}
          />
          <div className="flex justify-end gap-4">
            <CustomButton text="Cancel" style="secondary" handleOnClick={() => onOpenChange(false)} />
            <CustomButton text="Save new destination" type="submit" loading={isPending} />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
