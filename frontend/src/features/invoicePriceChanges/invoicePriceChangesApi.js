import { baseApi } from "../../lib/baseApi";
import { tagsFor } from "../../lib/invalidation";

export const invoicePriceChangesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // معاينة فقط: لا تغيّر أي بيانات
    previewInvoicePriceChange: builder.mutation({
      query: (body) => ({
        url: "InvoicePriceChanges/preview",
        method: "POST",
        body,
      }),
    }),
    applyInvoicePriceChange: builder.mutation({
      query: ({ confirmationToken, ...body }) => ({
        url: "InvoicePriceChanges/apply",
        method: "POST",
        body,
        headers: confirmationToken
          ? { "X-Step-Up-Confirmation": confirmationToken }
          : undefined,
      }),
      invalidatesTags: tagsFor("Invoice"),
    }),
    stepUpConfirm: builder.mutation({
      query: (data) => ({ url: "Auth/step-up-confirm", method: "POST", body: data }),
    }),
  }),
});

export const {
  usePreviewInvoicePriceChangeMutation,
  useApplyInvoicePriceChangeMutation,
  useStepUpConfirmMutation,
} = invoicePriceChangesApi;
