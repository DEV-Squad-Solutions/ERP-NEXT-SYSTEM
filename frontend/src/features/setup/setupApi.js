import { baseApi } from "../../lib/baseApi";

export const setupApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getSetupStatus: builder.query({
      query: () => "/Setup/status",
    }),
    restoreBackup: builder.mutation({
      // First-run import: the encrypted backup plus the key file of the environment that made it.
      query: ({ file, keyFile, setupToken }) => {
        const body = new FormData();
        body.append("file", file);
        body.append("keyFile", keyFile);
        return {
          url: "/Setup/restore-backup",
          method: "POST",
          body,
          ...(setupToken ? { headers: { "X-Setup-Token": setupToken } } : {}),
        };
      },
    }),
    initializeSetup: builder.mutation({
      query: (body) => ({
        url: "/Setup/initialize",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useGetSetupStatusQuery,
  useInitializeSetupMutation,
  useRestoreBackupMutation,
} = setupApi;
