"use client";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import { qrNameSchema } from "@/lib/validations/qrCode";
import { usePatchQrCode } from "@/services/qrCodes/qrCodeMutation";
import { TQrCode } from "@/types/qrCode";
import { showToast } from "@/utils/defaultToastOptions";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";

const schema = z.object({
  name: qrNameSchema,
  status: z.enum(["ACTIVE", "INACTIVE"]),
});
type FormValues = z.infer<typeof schema>;

const inputClass = "bg-gray px-6 py-3 h-[52px] rounded-2xl";

/** Edits name and status only. Slug is immutable; URL changes go through "Change destination". */
export default function EditQrCodeForm({ qr }: { qr: TQrCode }) {
  const queryClient = useQueryClient();
  const { replace } = useRouter();
  const { mutate: patchQr, isPending } = usePatchQrCode();

  const {
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: qr.name,
      status: qr.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    },
  });

  const onSubmit = (values: FormValues) => {
    patchQr(
      { id: qr.id, payload: values },
      {
        onSuccess: () => {
          showToast("success", "QR code updated");
          queryClient.invalidateQueries({ queryKey: ["qr-codes"] });
          queryClient.invalidateQueries({ queryKey: ["qr-code", qr.id] });
          replace(`/clinic/qr-codes/${qr.id}`);
        },
        onError: (error) => showToast("error", getAxiosErrorMessage(error)),
      },
    );
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="bg-dashboardBarBackground rounded-2xl p-6 space-y-10">
        <p className="text-2xl font-medium text-green">Edit QR Code</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label className="text-lg font-medium">
              Name<span className="text-red-500 text-sm ml-1">*</span>
            </Label>
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <Input {...field} maxLength={100} className={inputClass} />
              )}
            />
            {errors.name && <p className="text-sm text-red-500">{errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label className="text-lg font-medium">Slug</Label>
            <Input value={qr.slug} disabled className={`${inputClass} opacity-70`} />
            <p className="text-sm text-lightBlack">Locked: it is printed in the QR code.</p>
          </div>

          <div className="space-y-2">
            <Label className="text-lg font-medium">Status</Label>
            <Controller
              name="status"
              control={control}
              render={({ field }) => (
                <select
                  {...field}
                  className="bg-gray px-6 h-[52px] rounded-2xl w-full text-dashboardTextBlack"
                >
                  <option value="ACTIVE">Active: scans go to the destination</option>
                  <option value="INACTIVE">Inactive: scans go to the homepage</option>
                </select>
              )}
            />
          </div>
        </div>

        <p className="text-lightBlack">
          To change where this QR code points, use <b>Change destination</b> on the QR code page.
          Every change is kept in the destination history.
        </p>
      </div>

      <div className="flex justify-end gap-4">
        <CustomButton
          text="Cancel"
          style="secondary"
          handleOnClick={() => replace(`/clinic/qr-codes/${qr.id}`)}
        />
        <CustomButton text="Save" type="submit" loading={isPending} disabled={!isDirty} />
      </div>
    </form>
  );
}
