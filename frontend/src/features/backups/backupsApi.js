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
    getGoogleStatus: builder.query({ query: () => "/Backups/google", providesTags: ["BackupsGoogle"] }),
    saveGoogleClient: builder.mutation({
      query: (body) => ({ url: "/Backups/google/client", method: "PUT", body }),
      invalidatesTags: ["BackupsGoogle"],
    }),
    connectGoogle: builder.mutation({ query: (body) => ({ url: "/Backups/google/connect", method: "POST", body }) }),
    disconnectGoogle: builder.mutation({
      query: () => ({ url: "/Backups/google", method: "DELETE" }),
      invalidatesTags: ["BackupsGoogle", "Backups"],
    }),
    getBackupFolders: builder.query({ query: () => "/backup-destinations", providesTags: ["BackupFolders"] }),
    addBackupFolder: builder.mutation({
      query: (body) => ({ url: "/backup-destinations", method: "POST", body }),
      invalidatesTags: ["BackupFolders", "Backups"],
    }),
    testBackupFolder: builder.mutation({
      query: (id) => ({ url: `/backup-destinations/${id}/test`, method: "POST" }),
      invalidatesTags: ["BackupFolders"],
    }),
    toggleBackupFolder: builder.mutation({
      query: ({ id, enable }) => ({ url: `/backup-destinations/${id}/${enable ? "enable" : "disable"}`, method: "POST" }),
      invalidatesTags: ["BackupFolders", "Backups"],
    }),
    removeBackupFolder: builder.mutation({
      query: (id) => ({ url: `/backup-destinations/${id}`, method: "DELETE" }),
      invalidatesTags: ["BackupFolders", "Backups"],
    }),
    getBackupKey: builder.query({
      query: () => "/backups/key",
      providesTags: ["BackupKey"],
    }),
    ensureBackupKey: builder.mutation({
      query: () => ({ url: "/backups/key/ensure", method: "POST" }),
      invalidatesTags: ["BackupKey"],
    }),
    rotateBackupKey: builder.mutation({
      query: (body) => ({ url: "/backups/key/rotate", method: "POST", body }),
      invalidatesTags: ["BackupKey"],
    }),
    revealBackupKey: builder.mutation({
      query: (body) => ({ url: "/backups/key/reveal", method: "POST", body }),
    }),
    restoreBackup: builder.mutation({
      query: ({ id, confirmationToken, ...body }) => ({
        url: `/Backups/${id}/restore`,
        method: "POST",
        body,
        headers: confirmationToken
          ? { "X-Step-Up-Confirmation": confirmationToken }
          : undefined,
      }),
      invalidatesTags: ["Backups"],
    }),
    getUploadRestoreInfo: builder.query({ query: () => "/Backups/restore-upload/info" }),
    restoreUpload: builder.mutation({
      query: ({ file, keyFile, confirmationPhrase, credentialMode, confirmationToken }) => {
        const body = new FormData();
        body.append("file", file);
        body.append("keyFile", keyFile);
        body.append("confirmationPhrase", confirmationPhrase);
        body.append("credentialMode", String(credentialMode));
        return {
          url: "/Backups/restore-upload",
          method: "POST",
          body,
          headers: confirmationToken ? { "X-Step-Up-Confirmation": confirmationToken } : undefined,
        };
      },
      invalidatesTags: ["Backups"],
    }),
    deleteBackup: builder.mutation({
      query: ({ id, confirmationToken }) => ({
        url: `/Backups/${id}`,
        method: "DELETE",
        headers: confirmationToken
          ? { "X-Step-Up-Confirmation": confirmationToken }
          : undefined,
      }),
      invalidatesTags: ["Backups"],
    }),
    stepUpConfirm: builder.mutation({
      query: (data) => ({ url: "Auth/step-up-confirm", method: "POST", body: data }),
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
  useGetUploadRestoreInfoQuery,
  useRestoreUploadMutation,
  useDeleteBackupMutation,
  useStepUpConfirmMutation,
  useGetGoogleStatusQuery,
  useSaveGoogleClientMutation,
  useConnectGoogleMutation,
  useDisconnectGoogleMutation,
  useGetBackupFoldersQuery,
  useAddBackupFolderMutation,
  useTestBackupFolderMutation,
  useToggleBackupFolderMutation,
  useRemoveBackupFolderMutation,
  useGetBackupKeyQuery,
  useEnsureBackupKeyMutation,
  useRotateBackupKeyMutation,
  useRevealBackupKeyMutation,
} = backupsApi;
