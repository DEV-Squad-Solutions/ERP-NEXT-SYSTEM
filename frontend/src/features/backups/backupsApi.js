import { baseApi } from "../../lib/baseApi";

export const backupsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getBackupSettings: builder.query({
      query: () => "/Backups/settings",
      providesTags: ["Backups"],
    }),
    updateBackupSettings: builder.mutation({
      query: (body) => ({ url: "/Backups/settings", method: "PUT", body }),
      invalidatesTags: ["Backups"],
    }),
    getBackupDashboard: builder.query({
      query: () => "/Backups/dashboard",
      providesTags: ["Backups"],
    }),
    getBackupHistory: builder.query({
      query: (params) => ({ url: "/Backups", params }),
      providesTags: ["Backups"],
    }),
    createBackup: builder.mutation({
      query: (body) => ({ url: "/Backups", method: "POST", body }),
      invalidatesTags: ["Backups"],
    }),
    getRestorePreview: builder.query({
      query: ({ id, source }) => ({ url: `/Backups/${id}/restore-preview`, params: source ? { source } : undefined }),
    }),
    restoreBackup: builder.mutation({
      query: ({ id, ...body }) => ({ url: `/Backups/${id}/restore`, method: "POST", body }),
      invalidatesTags: ["Backups"],
    }),
  }),
});

export const {
  useGetBackupSettingsQuery,
  useUpdateBackupSettingsMutation,
  useGetBackupDashboardQuery,
  useGetBackupHistoryQuery,
  useCreateBackupMutation,
  useLazyGetRestorePreviewQuery,
  useRestoreBackupMutation,
} = backupsApi;
