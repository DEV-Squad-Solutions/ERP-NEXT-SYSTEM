import { baseApi } from "../../lib/baseApi";

export const screenAccessApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyScreenAccess: builder.query({
      query: () => "/ScreenAccess/me",
      providesTags: ["ScreenAccess"],
    }),
    getUserScreenAccess: builder.query({
      query: (userId) => `/ScreenAccess/users/${userId}`,
      providesTags: (_r, _e, userId) => [{ type: "ScreenAccess", id: userId }],
    }),
    setUserScreenAccess: builder.mutation({
      query: ({ userId, hiddenScreens, confirmationToken }) => ({
        url: `/ScreenAccess/users/${userId}`,
        method: "PUT",
        body: { hiddenScreens },
        headers: confirmationToken
          ? { "X-Step-Up-Confirmation": confirmationToken }
          : undefined,
      }),
      invalidatesTags: (_r, _e, { userId }) => [
        { type: "ScreenAccess", id: userId },
        "ScreenAccess",
      ],
    }),
  }),
});

export const {
  useGetMyScreenAccessQuery,
  useGetUserScreenAccessQuery,
  useSetUserScreenAccessMutation,
} = screenAccessApi;
