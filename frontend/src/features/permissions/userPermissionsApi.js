import { baseApi } from "../../lib/baseApi";

/** صلاحيات إضافية لكل مستخدم (مثل تعديل أسعار الأصناف في الفواتير). الأدمن عنده كل الصلاحيات دائما. */
export const userPermissionsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyPermissions: builder.query({
      query: () => "/UserPermissions/me",
      providesTags: ["UserPermissions"],
    }),
    getPermissionDefinitions: builder.query({
      query: () => "/UserPermissions/definitions",
    }),
    getUserPermissions: builder.query({
      query: (userId) => `/UserPermissions/users/${userId}`,
      providesTags: (_r, _e, userId) => [{ type: "UserPermissions", id: userId }],
    }),
    setUserPermissions: builder.mutation({
      query: ({ userId, permissions, confirmationToken }) => ({
        url: `/UserPermissions/users/${userId}`,
        method: "PUT",
        body: { permissions },
        headers: confirmationToken
          ? { "X-Step-Up-Confirmation": confirmationToken }
          : undefined,
      }),
      invalidatesTags: ["UserPermissions"],
    }),
  }),
});

export const PRICE_EDIT_PERMISSION = "invoices.price-edit";

export const {
  useGetMyPermissionsQuery,
  useGetPermissionDefinitionsQuery,
  useGetUserPermissionsQuery,
  useSetUserPermissionsMutation,
} = userPermissionsApi;
