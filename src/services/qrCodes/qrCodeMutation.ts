import { axiosInstance, ENDPOINTS } from "@/config/api-config";
import {
  TQrChangeDestinationPayload,
  TQrCode,
  TQrCreatePayload,
  TQrUpdatePayload,
} from "@/types/qrCode";
import { useMutation } from "@tanstack/react-query";

export const useCreateQrCode = () => {
  return useMutation({
    mutationFn: async (payload: TQrCreatePayload) => {
      const response = await axiosInstance.post(ENDPOINTS.qrCodes.create, payload);
      return response.data.data as TQrCode;
    },
  });
};

export const usePatchQrCode = () => {
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: TQrUpdatePayload }) => {
      const response = await axiosInstance.patch(ENDPOINTS.qrCodes.update(id), payload);
      return response.data.data as TQrCode;
    },
  });
};

export const useChangeQrDestination = () => {
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: TQrChangeDestinationPayload;
    }) => {
      const response = await axiosInstance.post(
        ENDPOINTS.qrCodes.destinations(id),
        payload,
      );
      return response.data.data as TQrCode;
    },
  });
};

export const useArchiveQrCode = () => {
  return useMutation({
    mutationFn: async (id: string) => {
      await axiosInstance.delete(ENDPOINTS.qrCodes.archive(id));
    },
  });
};

export const useRegenerateQrCode = () => {
  return useMutation({
    mutationFn: async (id: string) => {
      await axiosInstance.post(ENDPOINTS.qrCodes.regenerate(id));
    },
  });
};

/** Fetches a 2-minute presigned URL and triggers the browser download. */
export const useDownloadQrCode = () => {
  return useMutation({
    mutationFn: async (id: string) => {
      const response = await axiosInstance.get(ENDPOINTS.qrCodes.download(id));
      const url: string = response.data.data.url;
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    },
  });
};
