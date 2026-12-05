import { baseApi } from "../../lib/baseApi";
import { tagsFor } from "../../lib/invalidation";

// أسماء الحركات في الواجهة → قيم ItemMovementType في السيرفر.
const MOVEMENT_TYPE_VALUES = {
  sale: 1,
  saleReturn: 2,
  purchase: 3,
  purchaseReturn: 4,
  opening: 5,
  adjustmentIncrease: 6,
  adjustmentDecrease: 7,
  transferIn: 8,
  transferOut: 9,
};

export const inventoryApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // =========================================================
    // Items List
    // =========================================================
    getItems: builder.query({
      query: (params) => ({ url: "/items", method: "GET", params }),
      providesTags: (result) =>
        result?.items
          ? [
              ...result.items.map((i) => ({ type: "Item", id: i.id })),
              { type: "Item", id: "LIST" },
              { type: "Item", id: "SELECT" },
            ]
          : [
              { type: "Item", id: "LIST" },
              { type: "Item", id: "SELECT" },
            ],
    }),

    getItemById: builder.query({
      query: (id) => ({ url: `Items/${id}`, method: "GET" }),
      providesTags: (result, error, id) => [{ type: "Item", id }],
    }),

    getItemsSelect: builder.query({
      query: (params) => ({ url: "Items/select", method: "GET", params }),
      providesTags: [{ type: "Item", id: "SELECT" }],
    }),

    createItem: builder.mutation({
      query: (data) => ({ url: "Items", method: "POST", body: data }),
      invalidatesTags: tagsFor("Item"),
    }),

    updateItem: builder.mutation({
      query: ({ id, ...body }) => ({ url: `Items/${id}`, method: "PUT", body }),
      invalidatesTags: tagsFor("Item"),
    }),

    deleteItem: builder.mutation({
      query: (id) => ({ url: `Items/${id}`, method: "DELETE" }),
      invalidatesTags: tagsFor("Item"),
    }),

    // =========================================================
    // Stock Ledger
    // =========================================================
    // GET /inventory/ledger — صفحة من حركات المخزون مع رصيد كل صنف بعد الحركة.
    // الرصيد جاي من الحركة نفسها (QuantityAfter)، فمش بيتحسب بالجمع على الصفحة.
    getStockLedger: builder.query({
      query: ({
        pageNumber = 1,
        pageSize = 25,
        storeId,
        itemId,
        movementType,
        from,
        to,
        search,
      } = {}) => ({
        url: "inventory/ledger",
        method: "GET",
        params: {
          PageNumber: pageNumber,
          PageSize: pageSize,
          StoreId: storeId || undefined,
          ItemId: itemId || undefined,
          MovementType: movementType
            ? (MOVEMENT_TYPE_VALUES[movementType] ?? movementType)
            : undefined,
          FromDate: from || undefined,
          ToDate: to || undefined,
          Search: search || undefined,
        },
      }),
      providesTags: ["Inventory"],
    }),

    deleteStockEntry: builder.mutation({
      query: (id) => ({ url: `/inventory/ledger/${id}`, method: "DELETE" }),
      invalidatesTags: tagsFor("Item"),
    }),
  }),
});

export const {
  useGetItemsQuery,
  useGetItemByIdQuery,
  useCreateItemMutation,
  useUpdateItemMutation,
  useDeleteItemMutation,
  useGetStockLedgerQuery,
  useDeleteStockEntryMutation,
  useGetItemsSelectQuery,
} = inventoryApi;
