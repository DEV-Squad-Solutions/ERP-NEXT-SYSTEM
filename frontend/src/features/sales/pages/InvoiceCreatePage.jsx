import { useNavigate } from "react-router-dom";
import { Tag } from "lucide-react";
import Button from "../../../shared/components/ui/Button";
import { t } from "../../../i18n";
import CreateInvoiceForm from "../components/createComponents/CreateInvoiceForm";
import PriceEditGate from "../../invoicePriceChanges/components/PriceEditGate";

export default function InvoiceCreatePage() {
  const navigate = useNavigate();

  return (
    <div className=" animate-fadeUp ">
      <PriceEditGate>
        <div className="mb-3 flex justify-end">
          <Button variant="outline" onClick={() => navigate("/dashboard/sales/price-changes")}>
            <Tag size={14} /> {t("تعديل أسعار الأصناف في الفواتير")}
          </Button>
        </div>
      </PriceEditGate>
      <CreateInvoiceForm onSuccess={() => navigate("/dashboard/sales")} />
    </div>
  );
}
