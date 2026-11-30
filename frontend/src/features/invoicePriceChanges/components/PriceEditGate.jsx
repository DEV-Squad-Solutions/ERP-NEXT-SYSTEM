import { useSelector } from "react-redux";
import { selectIsAdmin } from "../../auth/authSlice";
import { PRICE_EDIT_PERMISSION, useGetMyPermissionsQuery } from "../../permissions/userPermissionsApi";

/** هل المستخدم الحالي يقدر يعدّل أسعار الأصناف في الفواتير (أدمن أو معه الصلاحية). */
export function useCanEditInvoicePrices() {
  const isAdmin = useSelector(selectIsAdmin);
  const { data } = useGetMyPermissionsQuery(undefined, { skip: isAdmin });
  return isAdmin || Boolean(data?.permissions?.includes(PRICE_EDIT_PERMISSION));
}

export default function PriceEditGate({ children, fallback = null }) {
  return useCanEditInvoicePrices() ? children : fallback;
}
