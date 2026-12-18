"use client";

import FormInput from "../components/ui/FormInput";
import { Controller } from "react-hook-form";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckboxInput } from "@/components/ui/CheckboxInput";
import { showToast } from "@/utils/defaultToastOptions";
import { useState, useRef } from "react";
import { formatDate } from "@/utils/formatDateTime";
import Image from "next/image";
import { CalenderInputIconV2, UploadPDFIcon } from "@/assets";
import { TCreateReferralForm } from "@/types/referral-form";
import { useCreateReferralForm } from "@/services/referralForm/referralFormMutation";
import { useUploadFile } from "@/services/s3/s3Mutatin";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { panelUrl } from "@/lib/panels";
import { cn } from "@/lib/utils";
import PdfModal from "@/app/(dashboards)/components/ViewPdfModal";
import { ResoucrceType } from "@prisma/client";
import CustomButton from "@/app/(dashboards)/components/custom-components/CustomButton";
import { TPractice } from "@/types/practice";
import { getAxiosErrorMessage } from "@/utils/getAxiosErrorMessage";
import CustomPopover from "@/app/(dashboards)/components/custom-components/Popover";
import Dropdown from "@/app/(dashboards)/components/custom-components/DropDown";
import { useSendEmail } from "@/services/EmailService";
import {
  referralAdminEmail,
  referralRegisteredDentistEmail,
  referralRegisteredPatientEmail,
  referralUnregisteredDentistEmail,
  referralUnRegisteredPatientEmail,
} from "@/constants/EmailTemplates";
import { UserRoles } from "@/types/common";

export const referralSchema = z.object({
  patientName: z
    .string()
    .min(2, "Full name must be at least 2 characters")
    .max(100, "Full name must be less than 100 characters"),
  patientDateOfBirth: z
    .preprocess(
      (val) => {
        if (typeof val === "string" && val) {
          return new Date(val);
        }
        return val === "" ? undefined : val;
      },
      z.date({
        required_error: "Date of birth is required",
        invalid_type_error: "Please select a valid date",
      }),
    )
    .refine((date) => {
      if (!date) return false;
      const today = new Date();
      const age = today.getFullYear() - date.getFullYear();
      return age >= 13 && age <= 120;
    }, "You must be between 13 and 120 years old"),
  patientEmail: z
    .string()
    .email("Please enter a valid email address")
    .min(1, "Email is required"),
  patientAddress: z
    .string()
    .min(6, "Address must be at least 6 characters long."),
  patientPhoneNumber: z
    .string()
    .regex(
      /^(\+44\s?7\d{3}|\(?07\d{3}\)?)\s?\d{3}\s?\d{3}$/,
      "Please enter a valid UK mobile phone number",
    )
    .refine(
      (val) => {
        const digitsOnly = val.replace(/\s+/g, "");
        return digitsOnly.length >= 10 && digitsOnly.length <= 15;
      },
      { message: "Phone number must be between 10 and 15 digits" },
    )
    .transform((val) => val.replace(/\s+/g, "")),
  referralName: z
    .string()
    .min(3, "Full name must be at least 3 characters")
    .max(100, "Full name must be less than 100 characters"),
  referralGDC: z
    .string()
    .min(4, "GDC number must be at least 4 characters")
    .max(20, "GDC number must be less than 20 characters"),
  referralPracticeNameAddress: z
    .string()
    .min(5, "Practice address must be at least 5 characters")
    .max(200, "Practice address must be less than 200 characters"),
  referralPhoneNumber: z
    .string()
    .regex(
      /^(\+44\s?7\d{3}|\(?07\d{3}\)?)\s?\d{3}\s?\d{3}$/,
      "Please enter a valid UK mobile phone number",
    )
    .refine(
      (val) => {
        const digitsOnly = val.replace(/\s+/g, "");
        return digitsOnly.length >= 10 && digitsOnly.length <= 15;
      },
      { message: "Phone number must be between 10 and 15 digits" },
    )
    .transform((val) => val.replace(/\s+/g, "")),
  referralEmail: z
    .string()
    .email("Please enter a valid email address")
    .min(1, "Email is required"),
  other: z.string().optional(),
  treatmentDetails: z.string().optional(),
  dentalSpecialty: z.string().optional(),
  cbct: z.string().optional(),
  attendTreatment: z.string(),

  medicalHistoryPdfUrl: z
    .array(z.any())
    .optional()
    .default([])
    .refine(
      (files) => !files || files.every((file) => file instanceof File),
      { message: "Please upload valid files" },
    )
    .refine(
      (files) =>
        !files || files.every((file) => file.type === "application/pdf"),
      { message: "Only PDF files are allowed" },
    )
    .refine(
      (files) =>
        !files || files.every((file) => file.size <= 5 * 1024 * 1024),
      { message: "Each file must be under 5MB" },
    ),
});

export type FormData = z.infer<typeof referralSchema>;

const CBCT_OPTIONS = new Set([
  "Single Tooth (≤5×5 cm)",
  "Quadrant (8×5 cm)",
  "Single Jaw (8×8 cm)",
  "Both Jaws (>8×8 cm)",
]);

const REFERRAL_DETAIL = {
  name: "referralDetails",
  options: [
    { label: "Implants", value: "Implants" },
    { label: "Periodontology", value: "Periodontology" },
    { label: "Oral Surgery", value: "Oral Surgery" },
    { label: "Dentures", value: "Dentures" },
    { label: "Root Canal", value: "Root Canal" },
    { label: "Paediatric Dentistry", value: "Paediatric Dentistry" },
    { label: "Orthodontics", value: "Orthodontics" },
    {
      label: "Treatment Planning & Advice",
      value: "Treatment Planning & Advice",
    },
  ],
};

const CBCT_DETAIL = {
  options: [
    { label: "Single Tooth (≤5×5 cm)", value: "Single Tooth (≤5×5 cm)" },
    { label: "Quadrant (8×5 cm)", value: "Quadrant (8×5 cm)" },
    { label: "Single Jaw (8×8 cm)", value: "Single Jaw (8×8 cm)" },
    { label: "Both Jaws (>8×8 cm)", value: "Both Jaws (>8×8 cm)" },
  ],
};

const TREATMENT_APPOINTMENT = {
  name: "attendTreatment",
  optionsDentist: [
    { label: "Yes", value: "yes" },
    { label: "No", value: "no" },
  ],
};

interface ReferralFormProps {
  practices: TPractice[];
}

export default function ReferralForm({ practices }: ReferralFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const { mutate: createReferralForm, isPending: creatingReferralFormLoader } =
    useCreateReferralForm();
  const { mutateAsync: uploadFile, isPending: uplaodFileLoader } =
    useUploadFile();

  const {
    handleSubmit,
    control,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(referralSchema),
    defaultValues: {
      patientName: "",
      patientDateOfBirth: new Date(),
      patientAddress: "",
      patientPhoneNumber: "",
      patientEmail: "",
      referralName: "",
      referralGDC: "",
      referralPracticeNameAddress: "",
      referralPhoneNumber: "",
      referralEmail: "",
      dentalSpecialty: "",
      cbct: "",
      attendTreatment: "yes",
      medicalHistoryPdfUrl: [],
      other: "",
      treatmentDetails: "",
    },
  });

  const handleReferralDetailChange = (value: string) => {
    if (CBCT_OPTIONS.has(value)) {
      setValue("cbct", value);
      setValue("dentalSpecialty", undefined);
    } else {
      setValue("dentalSpecialty", value);
      setValue("cbct", undefined);
    }
  };

  const handleUploadClick = () => fileInputRef.current?.click();

  const { mutate: sendEmailWithAttachment, isPending } = useSendEmail();

  const onSubmit = async (formData: FormData) => {
    console.log("Form submission started with data:", formData);

    // Validate that exactly one of cbct or dentalSpecialty is selected
    if (!formData.cbct && !formData.dentalSpecialty) {
      console.log(
        "Validation error: Neither cbct nor dentalSpecialty selected",
      );
      showToast(
        "error",
        "Please select one referral option (Dental Specialty or CBCT)",
      );
      return;
    }

    if (formData.cbct && formData.dentalSpecialty) {
      console.log("Validation error: Both cbct and dentalSpecialty selected");
      showToast(
        "error",
        "Please select only one option from Dental Specialty or CBCT",
      );
      return;
    }

    console.log("Validation passed, uploading files...");

    let fileUrls: string[] = [];
    if (formData.medicalHistoryPdfUrl && formData.medicalHistoryPdfUrl.length > 0) {
      try {
        const uploadResults = await Promise.all(
          formData.medicalHistoryPdfUrl.map((file) =>
            uploadFile({
              selectedFile: file,
              fileType: ResoucrceType.PDF,
            })
          )
        );
        fileUrls = uploadResults.map(
          (result) => `uploads/aspire-clinic/letters/${result.name}`
        );
        console.log("Files uploaded successfully:", fileUrls);
      } catch (error) {
        console.error("File upload error:", error);
        showToast("error", "Failed to upload medical history files");
        return;
      }
    }

    // Split patient name into first and last name
    const nameParts = formData.patientName.trim().split(/\s+/);
    const patientFirstName = nameParts[0] || "";
    const patientLastName = nameParts.slice(1).join(" ") || "";

    console.log("Patient name split:", { patientFirstName, patientLastName });

    if (!patientFirstName || !patientLastName) {
      console.log("Validation error: Missing first or last name");
      showToast("error", "Please enter both first and last name");
      return;
    }

    const referralDetail = {
      patientName: `{patientFirstName} ${patientLastName}`,
      patientDateOfBirth: formData.patientDateOfBirth,
      patientEmail: formData.patientEmail,
      patientPhoneNumber: formData.patientPhoneNumber,
      patientAddress: formData.patientAddress,
      referralName: formData.referralName,
      referralGDC: formData.referralGDC,
      referralPracticeNameAddress: formData.referralPracticeNameAddress,
      referralPhoneNumber: formData.referralPhoneNumber,
      referralEmail: formData.referralEmail,
      dentalSpecialty: formData.dentalSpecialty,
      cbct: formData.cbct,
      attendTreatment: formData.attendTreatment,
      treatmentDetails: formData.treatmentDetails,
      medicalHistoryPdfUrl: fileUrls,
      other: formData.other,
    };

    console.log("Calling createReferralForm with payload:", referralDetail);

    createReferralForm(
      {
        referralForm: referralDetail,
      },
      {
        onError: (error) => {
          console.error("Mutation error caught:", error);
          const err = getAxiosErrorMessage(error);
          console.error("Formatted error message:", err);
          showToast("error", err);
        },
        onSuccess: async (data) => {
          console.log("Mutation success, received data:", data);
          const adminEmailHtml = referralAdminEmail(formData);
          let patientEmailHtml = "";
          let referralDentistEmailHtml = "";
          const legacyBase = process.env.NEXT_PUBLIC_API_BASE_URL;

          if (data.patientId && data.patient) {
            patientEmailHtml = referralRegisteredPatientEmail(
              formData,
              panelUrl("patient", "/login", legacyBase),
            );
          } else {
            patientEmailHtml = referralUnRegisteredPatientEmail(formData);
          }

          if (data.referralDentistId && data.referralDentist) {
            referralDentistEmailHtml = referralRegisteredDentistEmail(
              formData,
              panelUrl("dentist", "/login", legacyBase),
            );
          } else {
            referralDentistEmailHtml = referralUnregisteredDentistEmail(
              formData,
              panelUrl("dentist", "/register", legacyBase),
            );
          }

          // Convert PDFs to base64 if they exist
          let pdfAttachments: Array<{
            content: string;
            filename: string;
            type: string;
            disposition: string;
          }> = [];

          if (
            formData.medicalHistoryPdfUrl &&
            formData.medicalHistoryPdfUrl.length > 0
          ) {
            try {
              pdfAttachments = await Promise.all(
                formData.medicalHistoryPdfUrl.map(async (file) => {
                  const arrayBuffer = await file.arrayBuffer();
                  return {
                    content: Buffer.from(arrayBuffer).toString("base64"),
                    filename: file.name,
                    type: "application/pdf",
                    disposition: "attachment",
                  };
                })
              );
            } catch (error) {
              console.error("Error converting PDFs to base64:", error);
              showToast("error", "Error processing PDF files");
              return;
            }
          }

          // // Send email to admin with attachment
          // sendEmailWithAttachment(
          //   {
          //     subject: "New Referral Form",
          //     html: adminEmailHtml,
          //     attachment: pdfBase64
          //       ? {
          //         content: pdfBase64,
          //         filename: pdfFileName!,
          //         type: "application/pdf",
          //         disposition: "attachment",
          //       }
          //       : null,
          //     userType: UserRoles.ADMIN
          //   }
          // );

          // // Send email to patient with attachment
          // sendEmailWithAttachment(
          //   {
          //     subject: "New Referral Form",
          //     html: patientEmailHtml,
          //     attachment: pdfBase64
          //       ? {
          //         content: pdfBase64,
          //         filename: pdfFileName!,
          //         type: "application/pdf",
          //         disposition: "attachment",
          //       }
          //       : null,
          //     userType: UserRoles.PATIENT,
          //     recieverMail: formData.patientEmail
          //   }
          // );

          // // Send email to dentist with attachment
          // sendEmailWithAttachment(
          //   {
          //     subject: "New Referral Form",
          //     html: referralDentistEmailHtml,
          //     attachment: pdfBase64
          //       ? {
          //         content: pdfBase64,
          //         filename: pdfFileName!,
          //         type: "application/pdf",
          //         disposition: "attachment",
          //       }
          //       : null,
          //     userType: UserRoles.DENTIST,
          //     recieverMail: formData.referralEmail
          //   }
          // );

          showToast("success", "Referral submitted successfully");
          reset();
        },
      },
    );
  };

  return (
    <div className="bg-feeGuide w-full min-h-screen py-16 font-opus flex justify-center items-center">
      <div className="zoom-out w-11/12 md:w-3/4 mx-auto flex justify-center items-center flex-col">
        <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-6xl">
          <h1 className="text-[40px] md:text-[52px] font-normal text-left">
            Referral Form
          </h1>
          <h2 className="text-[28px] md:text-[40px] font-medium mt-16 mb-8">
            Patient Details
          </h2>
          <FormInput
            type="text"
            name="patientName"
            label="Name of Patient"
            control={control}
            errorMessage={errors.patientName?.message}
            backgroundColor="#ECE8E3"
            marginTop="50px"
            padding="13px"
          />

          <div className="mt-[50px] flex flex-col gap-2 ">
            <Label className="w-1/3 text-[18px] md:text-[28px] font-normal font-opus text-nowrap pb-3">
              Date Of Birth
            </Label>
            {/* <Controller
              name="patientDateOfBirth"
              control={control}
              render={({ field }) => (
                <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="none"
                      type="button"
                      className={cn(
                        "relative w-full  p-[13px]  text-left font-opus outline-none flex-1 text-[24px] bg-[#ECE8E36] border border-solid border-[#000000] rounded-[10px]",
                        !field.value && "text-muted-foreground"
                      )}
                    >
                      {field.value ? (
                        <span className="mr-auto">
                          {formatDate(field.value)}
                        </span>
                      ) : (
                        <span className="mr-auto">Select date</span>
                      )}
                      <Image
                        src={CalenderInputIconV2}
                        alt="calender-input"
                        className="absolute right-4 top-1/2 h-6 w-6 -translate-y-1/2"
                      />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-full p-0">
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={(date) => date && field.onChange(date)}
                      captionLayout="dropdown"
                      showOutsideDays={false}
                      disabled={(date) =>
                        date > new Date() || date < new Date("1900-01-01")
                      }
                    />
                  </PopoverContent>
                </Popover>
              )}
            />
            {errors.patientDateOfBirth && (
              <p className=" text-red-500 text-lg">
                {errors.patientDateOfBirth.message}
              </p>
            )} */}
            <Controller
              name="patientDateOfBirth"
              control={control}
              render={({ field }) => (
                <CustomPopover
                  parentClassName="w-full"
                  trigger={
                    <button
                      type="button"
                      onClick={() => setIsCalendarOpen(!isCalendarOpen)}
                      className={cn(
                        "relative w-full text-left font-normal bg-transparent p-3  rounded-[10px] border border-solid border-black",
                        !field.value && "text-muted-foreground",
                      )}
                    >
                      {field.value ? (
                        <span className="mr-auto text-[28px] ">
                          {formatDate(field.value)}
                        </span>
                      ) : (
                        <span className="mr-auto">Select date</span>
                      )}
                      <Image
                        src={CalenderInputIconV2}
                        alt="calendar-input"
                        className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2"
                      />
                    </button>
                  }
                >
                  <div className="w-full p-3">
                    <div className="border-b border-gray-200 pb-2 mb-3 text-right">
                      <button
                        type="button"
                        className="text-sm hover:text-green"
                        onClick={() => {
                          field.onChange(null);
                          setIsCalendarOpen(false);
                        }}
                      >
                        Clear selection
                      </button>
                    </div>
                    <Calendar
                      mode="single"
                      selected={field.value}
                      onSelect={(date) => date && field.onChange(date)}
                      captionLayout="dropdown"
                      showOutsideDays={false}
                      disabled={(date) =>
                        date > new Date() || date < new Date("1900-01-01")
                      }
                    />
                  </div>
                </CustomPopover>
              )}
            />
            {errors.patientDateOfBirth && (
              <p className="text-sm text-red-500">
                {errors.patientDateOfBirth.message}
              </p>
            )}
          </div>
          <FormInput
            type="text"
            name="patientAddress"
            label="Address"
            control={control}
            errorMessage={errors.patientAddress?.message}
            backgroundColor="#ECE8E3"
            marginTop="50px"
            padding="13px"
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 flex-wrap justify-between flex-1 gap-16">
            <FormInput
              type="text"
              name="patientPhoneNumber"
              placeholder="e.g. +44 7123 456 789"
              label="Mobile Number"
              control={control}
              errorMessage={errors.patientPhoneNumber?.message}
              className="flex-1 w-full"
              backgroundColor="#ECE8E3"
              marginTop="50px"
              padding="13px"
            />
            <FormInput
              type="text"
              name="patientEmail"
              label="Email Address"
              control={control}
              errorMessage={errors.patientEmail?.message}
              className="flex-1 w-full"
              backgroundColor="#ECE8E3"
              marginTop="50px"
              padding="13px"
            />
          </div>

          {/* Medical History Section */}
          <div className="mt-6">
            <h2 className="text-[20px] md:text-[30px] font-normal">
              Medical History
            </h2>

            <div className="space-y-2">
              <Controller
                name="medicalHistoryPdfUrl"
                control={control}
                render={({ field }) => {
                  const files = Array.isArray(field.value) ? field.value : [];
                  return (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center gap-5">
                        <div
                          onClick={handleUploadClick}
                          className="cursor-pointer"
                        >
                          <input
                            id="fileUpload"
                            type="file"
                            accept="application/pdf"
                            multiple
                            ref={fileInputRef}
                            className="hidden"
                            onChange={(e) => {
                              if (e.target.files && e.target.files.length > 0) {
                                const newFiles = Array.from(e.target.files);
                                const updatedFiles = [...files, ...newFiles];
                                field.onChange(updatedFiles);
                              }
                            }}
                          />
                          <Image
                            src={UploadPDFIcon}
                            alt="upload-pdf"
                            height={80}
                            width={80}
                          />
                        </div>

                        <Label
                          htmlFor="fileUpload"
                          className="cursor-pointer text-green underline text-xl"
                        >
                          Upload Documents
                        </Label>
                      </div>

                      {files.length > 0 && (
                        <div className="flex flex-col gap-2">
                          {files.map((file: File, index: number) => (
                            <div
                              key={`${file.name}-${index}`}
                              className="flex items-center gap-3"
                            >
                              <PdfModal
                                pdfUrl={URL.createObjectURL(file)}
                                trigger={
                                  <div className="flex items-center gap-3 cursor-pointer text-lg">
                                    <span>{file.name}</span>
                                    <p className="underline text-green">
                                      See Document
                                    </p>
                                  </div>
                                }
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = files.filter(
                                    (_: File, i: number) => i !== index
                                  );
                                  field.onChange(updated);
                                }}
                                className="text-red-500 hover:text-red-700 text-sm underline"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              {errors.medicalHistoryPdfUrl && (
                <p className="text-sm text-red-500">
                  {errors.medicalHistoryPdfUrl.message as string}
                </p>
              )}
            </div>
          </div>

          <div>
            <h3 className="font-opus text-[20px] md:text-[30px] mt-16">
              Dental Specialty
            </h3>
            <div className="grid mt-4 justify-center items-start md:grid-cols-2 gap-1 lg:gap-2 lg:gap-x-20 min-w-max">
              {REFERRAL_DETAIL.options.map((option) => (
                <label
                  key={option.value}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="referralService"
                    value={option.value}
                    onChange={(e) => handleReferralDetailChange(e.target.value)}
                    className="w-5 h-5"
                  />
                  <span className="text-lg">{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h3 className="font-opus text-[20px] md:text-[30px] mt-16">CBCT</h3>
            <div className="grid mt-4 justify-center items-start md:grid-cols-2 gap-1 lg:gap-2 lg:gap-x-20 min-w-max">
              {CBCT_DETAIL.options.map((option) => (
                <label
                  key={option.value}
                  className="flex items-center gap-3 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="cbctService"
                    value={option.value}
                    onChange={(e) => handleReferralDetailChange(e.target.value)}
                    className="w-5 h-5"
                  />
                  <span className="text-lg">{option.label}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="mt-5 flex items-center">
            <label
              htmlFor="other"
              className="text-[18px] md:text-[25px] font-normal"
            >
              Other
            </label>
            <Controller
              name="other"
              control={control}
              defaultValue=""
              render={({ field }) => (
                <input
                  type="text"
                  {...field}
                  id="other"
                  className="ml-8 w-[200px] h-[40px] md:w-[334px] md:h-[55px] text-[24px] rounded-lg bg-feeGuide border border-black px-2 outline-none"
                />
              )}
            />
          </div>
          <div className="mt-16">
            <label
              htmlFor="treatmentDetails"
              className="text-[18px] md:text-[25px] font-normal block mb-4"
            >
              Please describe the treatment required in as much detail as
              possible
            </label>
            <Controller
              name="treatmentDetails"
              control={control}
              defaultValue=""
              render={({ field }) => (
                <textarea
                  {...field}
                  id="treatmentDetails"
                  className="w-full h-[223px] text-[24px]  bg-feeGuide border border-black rounded-lg p-4 outline-none"
                />
              )}
            />
          </div>
          <div className="mt-24">
            <h2 className="text-[28px] md:text-[40px] font-normal">
              Referring Dentist Details
            </h2>
            <FormInput
              type="text"
              name="referralName"
              label="Name of Dentist"
              control={control}
              errorMessage={errors.referralName?.message}
              backgroundColor="#ECE8E3"
              marginTop="50px"
              padding="13px"
            />
            <FormInput
              type="text"
              name="referralEmail"
              label="Email Address"
              control={control}
              errorMessage={errors.referralEmail?.message}
              className="flex-1"
              backgroundColor="#ECE8E3"
              marginTop="50px"
              padding="13px"
            />

            <div className="flex flex-wrap justify-between gap-16">
              <div className="flex flex-1 items-center">
                <FormInput
                  type="text"
                  name="referralPhoneNumber"
                  placeholder="e.g. +44 7123 456 789"
                  label="Phone Number"
                  control={control}
                  errorMessage={errors.referralPhoneNumber?.message}
                  className="flex-1"
                  backgroundColor="#ECE8E3"
                  marginTop="50px"
                  padding="13px"
                />
              </div>
              <FormInput
                type="text"
                name="referralGDC"
                label="GDC Number"
                control={control}
                errorMessage={errors.referralGDC?.message}
                backgroundColor="#ECE8E3"
                className="flex-1"
                marginTop="50px"
                padding="13px"
              />
            </div>

            {/* <div className="mt-[50px] flex flex-col gap-2">
              <Label className="w-1/3 text-[18px] md:text-[28px] font-normal font-opus text-nowrap pb-3">
                Practice Address
              </Label>
              <Controller
                name="referralPracticeNameAddress"
                control={control}
                render={({ field }) => (
                  <Dropdown
                    value={field.value}
                    onValueChange={(val) => {
                      setValue("referralPracticeNameAddress", val || "", { shouldValidate: true });
                      field.onChange(val || "");
                    }}
                    options={
                      practices.map((b) => ({
                        value: b.id,
                        label: `${b.name}, ${b.addressLine1}, ${b.town}, ${b.postcode}`,
                      })) || []
                    }
                    placeholder="Select Branch"
                    placeholderClassName="text-[28px] text-muted-foreground"
                    triggerClassName="w-full bg-transparent p-3 rounded-[10px] text-left border border-solid border-black"
                    contentClassName="w-full "
                    className="w-full shadow-sm border rounded-2xl"
                    showClearOption={true}
                    emptyText="No Practice Found"
                  />
                )}
              />

              {errors.referralPracticeNameAddress && (
                <p className="text-lg text-red-500">
                  {errors.referralPracticeNameAddress.message}
                </p>
              )}
            </div> */}

            <FormInput
              type="text"
              name="referralPracticeNameAddress"
              label=" Practice Address"
              control={control}
              errorMessage={errors.referralPracticeNameAddress?.message}
              backgroundColor="#ECE8E3"
              className="flex-1"
              marginTop="50px"
              padding="13px"
            />

            <div className="mt-16">
              <p className="text-[18px] md:text-[25px] font-normal font-opus mb-4">
                Would you like to attend the treatment appointment with the
                patient and shadow the dentist?
              </p>
              <div className="grid justify-center items-start lg:gap-x-20 grid-cols-2 mt-3">
                {TREATMENT_APPOINTMENT.optionsDentist.map((option, index) => (
                  <CheckboxInput
                    type="radio"
                    key={index}
                    name={TREATMENT_APPOINTMENT.name}
                    label={option.label}
                    value={option.value}
                    control={control}
                    radioName="name"
                  />
                ))}
              </div>
            </div>
          </div>
          <div className=" my-20 flex md:justify-end justify-center items-center md:items-start gap-2">
            <CustomButton
              text="Cancel"
              disabled={
                creatingReferralFormLoader || uplaodFileLoader || isPending
              }
              handleOnClick={() => reset()}
              className="text-[#A3A3A3] bg-gray  shadow-none hover:bg-lightGray font-medium text-2xl  h-14"
            />
            <CustomButton
              text={"Submit Form"}
              type="submit"
              className="text-2xl font-medium h-14"
              disabled={
                creatingReferralFormLoader || uplaodFileLoader || isPending
              }
              loading={
                creatingReferralFormLoader || uplaodFileLoader || isPending
              }
            />
          </div>
        </form>
      </div>
    </div>
  );
}
