import { axiosInstance, ENDPOINTS } from "@/config/api-config";
import { Response } from "@/types/common";
import { TQrCodeDetail, TQrCodeList, TQrStats } from "@/types/qrCode";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

export type TQrListParams = {
  page: number;
  pageSize?: number;
  status?: "ACTIVE" | "INACTIVE" | "ARCHIVED" | "ALL";
  search?: string;
};

export const useGetQrCodes = (params: TQrListParams) => {
  return useQuery({
    queryKey: ["qr-codes", params],
    queryFn: async () => {
      const response = await axiosInstance.get(ENDPOINTS.qrCodes.getAll, {
        params: {
          page: params.page,
          pageSize: params.pageSize,
          ...(params.status ? { status: params.status } : {}),
          ...(params.search ? { search: params.search } : {}),
        },
      });
      const responseData: Response<TQrCodeList> = response.data;
      return responseData.data;
    },
    placeholderData: keepPreviousData,
  });
};

export const useGetQrCode = (id: string) => {
  return useQuery({
    queryKey: ["qr-code", id],
    queryFn: async () => {
      const response = await axiosInstance.get(ENDPOINTS.qrCodes.get(id));
      const responseData: Response<TQrCodeDetail> = response.data;
      return responseData.data;
    },
    enabled: !!id,
    // Preview URL expires after 5 minutes; refresh before that.
    refetchInterval: 4 * 60 * 1000,
  });
};

export const useGetQrStats = (
  id: string,
  range: string,
  destinationId?: string,
) => {
  return useQuery({
    queryKey: ["qr-code-stats", id, range, destinationId ?? "all"],
    queryFn: async () => {
      const response = await axiosInstance.get(ENDPOINTS.qrCodes.stats(id), {
        params: { range, ...(destinationId ? { destinationId } : {}) },
      });
      const responseData: Response<TQrStats> = response.data;
      return responseData.data;
    },
    enabled: !!id,
  });
};
