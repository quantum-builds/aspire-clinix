"use client";
import { useState } from "react";
import { Control, Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import { createQrCodeSchema } from "@/lib/validations/qrCode";
import { useCreateQrCode } from "@/services/qrCodes/qrCodeMutation";
import { showToast } from "@/utils/defaultToastOptions";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";
import DestinationFields, { TDestinationFormValues } from "./DestinationFields";
import { getServerFieldErrors } from "./fieldErrors";
import { slugify } from "./qrUtils";

type FormValues = TDestinationFormValues & { name: string; slug: string };

const inputClass = "bg-gray px-6 py-3 h-[52px] rounded-2xl";

export default function QrCodeForm() {
  const queryClient = useQueryClient();
  const { replace } = useRouter();
  const { mutate: createQr, isPending } = useCreateQrCode();
  const [slugTouched, setSlugTouched] = useState(false);

  const {
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(createQrCodeSchema),
    defaultValues: {
      name: "",
      slug: "",
      destinationUrl: "",
      label: "",
      addUtm: true,
      utmSource: "",
      utmMedium: "",
      utmCampaign: "",
    },
  });

  const slug = useWatch({ control, name: "slug" });
  const baseUrl =
    (process.env.NEXT_PUBLIC_APP_URL || (typeof window !== "undefined" ? window.location.origin : ""))
      .replace(/\/+$/, "");

  const onSubmit = (values: FormValues) => {
    createQr(
      {
        name: values.name,
        slug: values.slug,
        destinationUrl: values.destinationUrl,
        label: values.label || undefined,
        addUtm: values.addUtm,
        utmSource: values.utmSource || undefined,
        utmMedium: values.utmMedium || undefined,
        utmCampaign: values.utmCampaign || undefined,
      },
      {
        onSuccess: (qr) => {
          showToast("success", "QR code created");
          queryClient.invalidateQueries({ queryKey: ["qr-codes"] });
          replace(`/clinic/qr-codes/${qr.id}`);
        },
        onError: (error) => {
          const fieldErrors = getServerFieldErrors(error);
          Object.entries(fieldErrors).forEach(([key, message]) =>
            setError(key as keyof FormValues, { message }),
          );
          showToast("error", getAxiosErrorMessage(error));
        },
      },
    );
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <div className="bg-dashboardBarBackground rounded-2xl p-6 space-y-10">
        <p className="text-2xl font-medium text-green">Create QR Code</p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label className="text-lg font-medium">
              Name<span className="text-red-500 text-sm ml-1">*</span>
            </Label>
            <Controller
              name="name"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  maxLength={100}
                  placeholder="e.g. Main Road Hoarding"
                  className={inputClass}
                  onChange={(e) => {
                    field.onChange(e);
                    if (!slugTouched) {
                      setValue("slug", slugify(e.target.value), { shouldValidate: false });
                    }
                  }}
                />
              )}
            />
            {errors.name && <p className="text-sm text-red-500">{errors.name.message}</p>}
          </div>

          <div className="space-y-2">
            <Label className="text-lg font-medium">
              Slug<span className="text-red-500 text-sm ml-1">*</span>
            </Label>
            <Controller
              name="slug"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  maxLength={50}
                  placeholder="e.g. hoarding-a1"
                  className={inputClass}
                  onChange={(e) => {
                    setSlugTouched(true);
                    field.onChange(e.target.value.toLowerCase());
                  }}
                />
              )}
            />
            <p className="text-sm text-lightBlack break-all">
              QR link: <b>{baseUrl}/go/{slug || "your-slug"}</b>
            </p>
            {errors.slug && <p className="text-sm text-red-500">{errors.slug.message}</p>}
          </div>
        </div>

        <div className="flex items-start gap-3 rounded-2xl bg-red-50 border border-red-200 px-6 py-4 text-red-700">
          <AlertTriangle size={20} className="mt-0.5 shrink-0" />
          <p>
            The slug <b>cannot be changed after creation</b>, because it is printed in the QR code.
            You can change the destination URL at any time.
          </p>
        </div>

        <DestinationFields
          // The create form has extra fields (name, slug); the shared part matches.
          control={control as unknown as Control<TDestinationFormValues>}
          errors={errors}
          campaignPlaceholder={`${slug || "slug"}-v1`}
        />
      </div>

      <div className="flex justify-end gap-4">
        <CustomButton text="Cancel" style="secondary" handleOnClick={() => replace("/clinic/qr-codes")} />
        <CustomButton text="Create QR Code" type="submit" loading={isPending} />
      </div>
    </form>
  );
}
