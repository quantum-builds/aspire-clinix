"use client";
import { useState } from "react";
import { Control, Controller, FieldErrors } from "react-hook-form";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type TDestinationFormValues = {
  destinationUrl: string;
  label?: string;
  addUtm: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

type Props = {
  control: Control<TDestinationFormValues>;
  errors: FieldErrors<TDestinationFormValues>;
  campaignPlaceholder: string;
};

const inputClass = "bg-gray px-6 py-3 h-[52px] rounded-2xl";

/** URL + label + UTM fields shared by "Create QR" and "Change destination". */
export default function DestinationFields({ control, errors, campaignPlaceholder }: Props) {
  const [showUtm, setShowUtm] = useState(false);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-2">
          <Label className="text-lg font-medium">
            Destination URL<span className="text-red-500 text-sm ml-1">*</span>
          </Label>
          <Controller
            name="destinationUrl"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                maxLength={2048}
                placeholder="/whitening-offer or https://aspireclinic.co.uk/offer"
                className={inputClass}
              />
            )}
          />
          <p className="text-sm text-lightBlack">
            A path on this website (starting with /) or an https:// link on an allowed domain.
          </p>
          {errors.destinationUrl && (
            <p className="text-sm text-red-500">{errors.destinationUrl.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label className="text-lg font-medium">Label (optional)</Label>
          <Controller
            name="label"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                value={field.value ?? ""}
                maxLength={100}
                placeholder="e.g. Whitening offer - December"
                className={inputClass}
              />
            )}
          />
          {errors.label && <p className="text-sm text-red-500">{errors.label.message}</p>}
        </div>
      </div>

      <div className="border rounded-2xl">
        <button
          type="button"
          onClick={() => setShowUtm((v) => !v)}
          className="w-full flex items-center justify-between px-6 py-4 text-lg font-medium"
        >
          Analytics tracking (UTM)
          {showUtm ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>

        {showUtm && (
          <div className="px-6 pb-6 space-y-6">
            <Controller
              name="addUtm"
              control={control}
              render={({ field }) => (
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!field.value}
                    onChange={(e) => field.onChange(e.target.checked)}
                    className="size-5 accent-green"
                  />
                  <span>Add UTM parameters to the destination (recommended for website analytics)</span>
                </label>
              )}
            />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(
                [
                  ["utmSource", "Source", "qr"],
                  ["utmMedium", "Medium", "offline"],
                  ["utmCampaign", "Campaign", campaignPlaceholder],
                ] as const
              ).map(([name, label, placeholder]) => (
                <div key={name} className="space-y-2">
                  <Label className="text-base font-medium">{label}</Label>
                  <Controller
                    name={name}
                    control={control}
                    render={({ field }) => (
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        maxLength={100}
                        placeholder={placeholder}
                        className={inputClass}
                      />
                    )}
                  />
                  {errors[name] && (
                    <p className="text-sm text-red-500">{errors[name]?.message}</p>
                  )}
                </div>
              ))}
            </div>
            <p className="text-sm text-lightBlack">
              Leave empty to use the defaults. Existing utm_* parameters in the URL are never overwritten.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
