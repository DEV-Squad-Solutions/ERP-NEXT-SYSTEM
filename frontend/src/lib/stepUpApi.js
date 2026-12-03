import { baseApi } from "./baseApi";

/** تأكيد الهوية للإجراءات الحساسة (step-up): اسم المستخدم وكلمة المرور مقابل رمز قصير مربوط بالإجراء. */
export const stepUpApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    stepUpConfirm: builder.mutation({
      query: (data) => ({ url: "Auth/step-up-confirm", method: "POST", body: data }),
    }),
  }),
});

export const { useStepUpConfirmMutation } = stepUpApi;
