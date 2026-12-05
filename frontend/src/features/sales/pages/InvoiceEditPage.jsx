// features/sales/pages/InvoiceEditPage.jsx

import { useState, useEffect, useRef, useMemo } from "react";
import { asList } from "../../../lib/asList";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Save, ArrowRight, Plus, AlertCircle } from "lucide-react";

import {
  useGetInvoiceByIdQuery,
  useUpdateInvoiceMutation,
} from "../../invoices/invoicesApi";

import { buildInvoiceUpdateBody } from "../../invoices/components/buildInvoicePayload";

import {
  useGetPartiesSelectQuery,
  useGetPartyContainerStoreQuery,
} from "../../partners/partiesApi";

import { useGetStoresSelectQuery } from "../../stores/storesApi";
import { useGetDriversSelectQuery } from "../../drivers/driversApi";
import { useGetCountriesSelectQuery } from "../../countries/countriesApi";
import { useGetCashboxOptionsQuery } from "../../cashboxes/cashboxesApi";
import { useGetCashMovementTypeOptionsQuery } from "../../cashboxes/cashMovementTypesApi";

import { useGetItemsCategoriesSelectQuery } from "../../itemsCategories/itemsCategoriesApi";

// مهم:
// جلب الأصناف لأن السطر ممكن يكون صنف موجود أو صنف يدوي
import { useGetItemsSelectQuery } from "../../inventory/inventoryApi";

import CompactSelect from "../../../shared/components/ui/CompactSelect";
import Input from "../../../shared/components/ui/Input";
import Button from "../../../shared/components/ui/Button";
import { useFiscalYearGuard } from "../../../lib/useFiscalYearGuard";
import ReadOnlyFiscalYearBanner from "../../../shared/components/ui/ReadOnlyFiscalYearBanner";

import InvoiceLineRow from "../components/createComponents/NewInvoiceLineRow";
import ContainerLineRow from "../components/editComponents/ContainerLineRow";

import { t, seededName } from "../../../i18n";
import { getDir, getLocale } from "../../../i18n";
import { rules as formRules, LIMITS as FORM_LIMITS } from "../../../lib/formRules";
const paymentTermOptions = [
  { value: "Cash", label: t("نقدي") },
  { value: "Credit", label: t("آجل") },
];

const invoiceTypeOptions = [
  { value: "Sales", label: t("بيع") },
  { value: "Purchase", label: t("شراء") },
  { value: "SalesReturn", label: t("مرتجع بيع") },
  { value: "PurchaseReturn", label: t("مرتجع شراء") },
];

const invoiceContentTypeOptions = [
  { value: "Items", label: t("أصناف") },
  { value: "Containers", label: t("عبوات") },
];

const paymentStatusLabels = {
  Unpaid: t("غير مدفوعة"),
  PartiallyPaid: t("مدفوعة جزئيًا"),
  Paid: t("مدفوعة بالكامل"),
};

const currencyLabels = {
  EGP: t("جنيه مصري"),
  USD: t("دولار أمريكي"),
  EUR: t("يورو"),
  GBP: t("جنيه إسترليني"),
  SAR: t("ريال سعودي"),
  AED: t("درهم إماراتي"),
  KWD: t("دينار كويتي"),
};

const emptyLine = () => ({
  id: null,
  sourceInvoiceLineId: null,

  itemId: null,
  itemName: "",
  itemCode: "",

  // true معناها السطر يدوي وليس مربوطًا بصنف من المخزون
  isTemporaryItem: true,

  itemUnitId: null,
  itemUnitName: "",

  count: 0,
  weight: 0,
  quantity: 0,
  price: 0,

  notes: "",

  returnUnitCost: null,
});

const emptyContainerLine = () => ({
  id: null,
  containerId: null,
  containerName: "",
  outgoingUnits: 0,
  incomingUnits: 0,
});

export default function InvoiceEditPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isReadOnly: isFiscalYearReadOnly, fiscalYear } = useFiscalYearGuard();

  const {
    data: invoice,
    isLoading,
    isError,
    refetch,
  } = useGetInvoiceByIdQuery(id);

  const [updateInvoice, { isLoading: isSaving }] = useUpdateInvoiceMutation();

  const { data: parties, isLoading: isLoadingParties } =
    useGetPartiesSelectQuery();

  const { data: stores, isLoading: isLoadingStores } =
    useGetStoresSelectQuery();

  const { data: countries, isLoading: isLoadingCountries } =
    useGetCountriesSelectQuery();

  const { data: drivers, isLoading: isLoadingDrivers } =
    useGetDriversSelectQuery();

  const { data: itemsCategories, isLoading: isLoadingCategories } =
    useGetItemsCategoriesSelectQuery();

  // =========================================================
  // الأصناف
  // =========================================================

  const {
    data: itemsResponse,
    isLoading: isLoadingItems,
    isFetching: isFetchingItems,
    isError: isItemsError,
  } = useGetItemsSelectQuery();

  /**
   * الـ API ممكن يرجع:
   *
   * [
   *   { id, name, code }
   * ]
   *
   * أو:
   *
   * {
   *   items: [...]
   * }
   *
   * لذلك بنوحّد الشكل هنا.
   */
  const items = useMemo(() => {
    if (Array.isArray(itemsResponse)) {
      return itemsResponse;
    }

    if (Array.isArray(itemsResponse?.items)) {
      return itemsResponse.items;
    }

    if (Array.isArray(itemsResponse?.data)) {
      return itemsResponse.data;
    }

    return [];
  }, [itemsResponse]);

  const itemOptions = useMemo(() => {
    return asList(items).map((item) => ({
      value: item.id,
      label: item.code ? `${item.name} - ${item.code}` : item.name,
    }));
  }, [items]);

  // =========================================================
  // خيارات القوائم المنسدلة — تتحسب مرة واحدة لحد ما المصدر يتغير
  // بدل ما تتبني array جديد في كل render (بيقلل إعادة رندر الأبناء
  // وبيمنع مشاكل reference-equality في أي مكون بيقارن props)
  // =========================================================

  const partyOptions = useMemo(
    () => asList(parties).map((p) => ({ value: p.id, label: p.name })) || [],
    [parties],
  );

  const storeOptions = useMemo(
    () => asList(stores).map((s) => ({ value: s.id, label: s.name })) || [],
    [stores],
  );

  const countryOptions = useMemo(
    () => asList(countries).map((c) => ({ value: c.id, label: c.name })),
    [countries],
  );

  const driverOptions = useMemo(
    () => asList(drivers).map((d) => ({ value: d.id, label: d.name })) || [],
    [drivers],
  );

  const itemsCategoryOptions = useMemo(
    () => asList(itemsCategories).map((c) => ({ value: c.id, label: c.name })) || [],
    [itemsCategories],
  );

  const [form, setForm] = useState(null);

  const [lines, setLines] = useState([]);

  const [containerLines, setContainerLines] = useState([]);

  const [rowVersion, setRowVersion] = useState(null);

  const [containerStoreName, setContainerStoreName] = useState("");

  const prevPartyIdRef = useRef(null);

  const hasPayment = Number(form?.paidAmount) > 0;

  // =========================================================
  // الخزائن
  // =========================================================

  const { data: cashboxes } = useGetCashboxOptionsQuery(undefined, {
    skip: !hasPayment,
  });

  const { data: cashMovementTypeOptions } = useGetCashMovementTypeOptionsQuery(
    undefined,
    {
      skip: !hasPayment,
    },
  );

  const cashboxOptions = useMemo(
    () =>
      asList(cashboxes).map((c) => ({
        value: c.id,
        label: `${c.name} (${currencyLabels[c.currency] || c.currency})`,
      })) || [],
    [cashboxes],
  );

  // =========================================================
  // مخزن العبوات الخاص بالعميل
  // =========================================================

  const {
    data: partyContainerStoreData,
    isFetching: isLoadingPartyContainerStore,
  } = useGetPartyContainerStoreQuery(form?.businessPartnerId, {
    skip: !form?.businessPartnerId,
  });

  // =========================================================
  // تعبئة الفورم من الفاتورة
  // =========================================================

  useEffect(() => {
    if (!invoice) return;

    setForm({
      invoiceType: invoice.invoiceType,

      paymentTerm: invoice.paymentTerm,

      contentType: invoice.contentType,

      invoiceDate: invoice.invoiceDate,

      dueDate: invoice.dueDate,

      businessPartnerId: invoice.businessPartnerId,

      storeId: invoice.storeId,

      containerStoreId: invoice.containerStoreId,

      countryId: invoice.countryId,

      driverId: invoice.driverId,

      actualDriverName: invoice.actualDriverName || "",

      vehicleNumber: invoice.vehicleNumber || "",

      exportInvoiceCode: invoice.exportInvoiceCode || "",

      partnerInvoiceNo: invoice.partnerInvoiceNo || "",

      itemsCategoryId: invoice.itemsCategoryId || "",

      exchangeRate: invoice.exchangeRate ?? "",

      discountAmount: invoice.discountAmount ?? 0,

      paidAmount: invoice.paidAmount ?? 0,

      cashboxId: invoice.cashboxId ?? "",

      cashboxName: invoice.cashboxName || "",

      cashMovementTypeId: invoice.cashMovementTypeId ?? "",

      cashMovementTypeName: invoice.cashMovementTypeName || "",

      cashboxExchangeRate: invoice.cashboxExchangeRate ?? "",

      notes: invoice.notes || "",

      wbWeight: invoice.wbWeight ?? "",

      wbScaleDifference: invoice.wbScaleDifference ?? "",

      wbDiscount: invoice.wbDiscount ?? "",
    });

    // =======================================================
    // مهم جدًا:
    //
    // itemId ممكن يكون null
    //
    // لو itemId موجود => صنف من المخزون
    //
    // لو itemId null => صنف يدوي
    // =======================================================

    setLines(
      invoice.lines?.length
        ? invoice.lines.map((l) => ({
            id: l.id,

            sourceInvoiceLineId: l.sourceInvoiceLineId ?? null,

            itemId: l.itemId ?? null,

            itemName: l.itemName || "",

            itemCode: l.itemCode || "",

            // أهم تعديل:
            // الصنف اليدوي يتحدد من عدم وجود itemId
            isTemporaryItem: l.itemId == null,

            itemUnitId: l.itemUnitId ?? null,

            itemUnitName: l.itemUnitName || "",

            count: l.count ?? 0,

            weight: l.weight ?? 0,

            quantity: l.quantity ?? 0,

            price: l.price ?? 0,

            notes: l.notes || "",

            returnUnitCost: l.returnUnitCost ?? null,
          }))
        : Array.from({ length: 10 }, () => emptyLine()),
    );

    setContainerLines(
      invoice.containerLines?.length
        ? invoice.containerLines.map((c) => ({
            id: c.id,

            containerId: c.containerId ?? null,

            containerName: c.containerName || "",

            outgoingUnits: c.outgoingUnits ?? 0,

            incomingUnits: c.incomingUnits ?? 0,
          }))
        : [],
    );

    setContainerStoreName(invoice.containerStoreName || "");

    setRowVersion(invoice.rowVersion);

    prevPartyIdRef.current = invoice.businessPartnerId;
  }, [invoice]);

  // =========================================================
  // تغيير العميل
  // =========================================================

  useEffect(() => {
    if (!form) return;

    if (form.businessPartnerId === prevPartyIdRef.current) {
      return;
    }

    if (!partyContainerStoreData) {
      return;
    }

    prevPartyIdRef.current = form.businessPartnerId;

    const store = partyContainerStoreData.containerStore;

    if (store?.id) {
      setForm((prev) => ({
        ...prev,
        containerStoreId: store.id,
        // في فاتورة العبوات، مخزن الفاتورة لازم يطابق مخزن العبوات.
        ...(prev.contentType === "Containers" ? { storeId: store.id } : {}),
      }));

      // الحركات القديمة كانت على مخزن تاني — بنمسحها.
      setContainerLines([]);

      setContainerStoreName(store.name || "");

      toast.info(t("تم تحديد مخزن العبوات تلقائيًا: {0}", { 0: store.name || "—" }));
    } else {
      setForm((prev) => ({
        ...prev,
        containerStoreId: null,
      }));

      setContainerLines([]);

      setContainerStoreName("");

      toast.warning(t("العميل ده مالوش مخزن عبوات مرتبط"));
    }
  }, [partyContainerStoreData, form?.businessPartnerId]);

  // =========================================================
  // لو المدفوع رجع صفر
  // =========================================================

  useEffect(() => {
    if (!form) return;

    if (!hasPayment && (form.cashboxId || form.cashMovementTypeId)) {
      setForm((prev) => ({
        ...prev,

        cashboxId: "",
        cashboxName: "",

        cashMovementTypeId: "",
        cashMovementTypeName: "",

        cashboxExchangeRate: "",
      }));
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPayment]);

  // =========================================================
  // Helpers
  // =========================================================

  const setField = (key, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleCashboxChange = (cashboxId) => {
    const cashbox = asList(cashboxes).find((c) => String(c.id) === String(cashboxId));

    setField("cashboxId", cashboxId);

    setField("cashboxName", cashbox?.name || "");
  };

  const handleCashMovementTypeChange = (typeId) => {
    const type = asList(cashMovementTypeOptions).find(
      (t) => String(t.id) === String(typeId),
    );

    setField("cashMovementTypeId", typeId);

    setField("cashMovementTypeName", seededName(type?.name) || "");
  };

  // =========================================================
  // Invoice Lines
  // =========================================================

  const updateLine = (index, updatedLine) => {
    setLines((prev) =>
      prev.map((line, i) => (i === index ? updatedLine : line)),
    );
  };

  const addLine = () => {
    setLines((prev) => [...prev, emptyLine()]);
  };

  const removeLine = (index) => {
    setLines((prev) => prev.filter((_, i) => i !== index));
  };

  // =========================================================
  // Container Lines
  // =========================================================

  const updateContainerLine = (index, updated) => {
    setContainerLines((prev) =>
      prev.map((line, i) => (i === index ? updated : line)),
    );
  };

  const addContainerLine = () => {
    setContainerLines((prev) => [...prev, emptyContainerLine()]);
  };

  const removeContainerLine = (index) => {
    setContainerLines((prev) => prev.filter((_, i) => i !== index));
  };

  // =========================================================
  // حسابات العرض فقط
  // =========================================================

  const displaySubtotal = useMemo(
    () =>
      lines.reduce(
        (sum, line) =>
          sum + (Number(line.quantity) || 0) * (Number(line.price) || 0),
        0,
      ),
    [lines],
  );

  const displayTotal = Math.max(
    displaySubtotal - (Number(form?.discountAmount) || 0),
    0,
  );

  const displayRemaining = Math.max(
    displayTotal - (Number(form?.paidAmount) || 0),
    0,
  );

  const displayWbTotal =
    (parseFloat(form?.wbWeight) || 0) -
    (parseFloat(form?.wbScaleDifference) || 0) -
    (parseFloat(form?.wbDiscount) || 0);

  const isReturnInvoice =
    form?.invoiceType === "SalesReturn" ||
    form?.invoiceType === "PurchaseReturn";

  // فاتورة عبوات فقط: بدون أصناف وبدون قيمة مالية (خصم/مدفوع/خزنة).
  const isContainersInvoice = form?.contentType === "Containers";

  // التبديل بين أصناف/عبوات في التعديل. عند اختيار العبوات بنشيل سطور
  // الأصناف والخصم والمدفوع والخزنة، وعند الرجوع للأصناف بنفضّي العبوات.
  const handleContentTypeChange = (value) => {
    if (!form || value === form.contentType) {
      return;
    }

    if (value === "Containers") {
      const containerStoreId =
        form.containerStoreId ||
        partyContainerStoreData?.containerStore?.id ||
        null;

      setLines([]);
      setForm((prev) => ({
        ...prev,
        contentType: value,
        // الباك إند بيشترط إن مخزن الفاتورة يكون هو نفسه مخزن العبوات.
        storeId: containerStoreId ?? prev.storeId,
        containerStoreId,
        discountAmount: 0,
        paidAmount: 0,
        cashboxId: "",
        cashboxName: "",
        cashMovementTypeId: "",
        cashMovementTypeName: "",
        cashboxExchangeRate: "",
      }));
      return;
    }

    // رجوع للأصناف: المخزن كان متجبّر على مخزن العبوات، فلازم يختار
    // المستخدم مخزنًا عاديًا من جديد (الباك إند بيرفض مخزن العبوات
    // مع فاتورة أصناف).
    setContainerLines([]);
    setForm((prev) => ({ ...prev, contentType: value, storeId: "" }));
  };

  // =========================================================
  // حفظ التعديل
  // =========================================================

  const handleSubmit = async () => {
    if (!form) return;

    // =====================================================
    // مهم:
    //
    // بعض حقول الأسطر (زي السعر) ممكن تتحدّث في الـ state بتاعها
    // على onBlur جوه InvoiceLineRow. لو المستخدم كتب في السعر
    // ودوس "حفظ" على طول من غير ما يخرج من الحقل (Tab/كليك برا)،
    // الـ blur ميحصلش قبل ما handleSubmit يشتغل، فآخر قيمة كتبها
    // متوصلش لـ lines state. الحل: نشيل الـ focus من أي input
    // نشط يدوي عشان نجبر أي onBlur commit يحصل الأول.
    // =====================================================

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // بننتظر تكة واحدة عشان أي setState جوه onBlur يتطبق فعليًا
    // قبل ما نقرأ lines وننادي buildInvoiceUpdateBody
    await new Promise((resolve) => setTimeout(resolve, 0));

    if (isContainersInvoice) {
      if (!form.containerStoreId) {
        toast.error(
          t("العميل/المورد مالوش مخزن عبوات مرتبط — اختر طرفًا له مخزن عبوات أولًا"),
        );
        return;
      }

      const validContainerLines = containerLines.filter(
        (line) =>
          Number(line.containerId) > 0 &&
          ((Number(line.outgoingUnits) || 0) > 0 ||
            (Number(line.incomingUnits) || 0) > 0),
      );

      if (validContainerLines.length === 0) {
        toast.error(t("أضف حركة عبوة واحدة على الأقل (صادر أو وارد)"));
        return;
      }
    } else {
      if (!form.storeId || !Number(form.storeId)) {
        toast.error(t("اختر المخزن قبل الحفظ"));
        return;
      }

      const hasInvalidLine = lines.some((line) => {
        const hasAnyData =
          line.itemId ||
          String(line.itemName || "").trim() ||
          Number(line.count) > 0 ||
          Number(line.weight) > 0 ||
          Number(line.quantity) > 0;

        if (!hasAnyData) {
          return false;
        }

        return Number(line.count) <= 0 || Number(line.weight) <= 0;
      });

      if (hasInvalidLine) {
        toast.error(
          t("في سطر ناقص بيانات (العدد أو الوزن لازم يكونوا أكبر من صفر)"),
        );
        return;
      }
    }

    {
      const subtotal = displaySubtotal;
      const discountValue = Number(form.discountAmount) || 0;
      const paidValue = Number(form.paidAmount) || 0;
      const editError =
        formRules.text(form.notes, { max: FORM_LIMITS.notes }) ||
        formRules.amount(form.discountAmount, { required: false, kind: "nonNegative" }) ||
        formRules.amount(form.paidAmount, { required: false, kind: "nonNegative" }) ||
        (discountValue > subtotal + 0.005 ? t("الخصم لا يمكن أن يزيد عن إجمالي الفاتورة") : null) ||
        (!isContainersInvoice && paidValue > Math.max(subtotal - discountValue, 0) + 0.005
          ? t("المدفوع لا يمكن أن يزيد عن صافي الفاتورة")
          : null) ||
        (!isContainersInvoice && lines.length > FORM_LIMITS.maxLines
          ? formRules.M.maxLines(FORM_LIMITS.maxLines)
          : null) ||
        (!isContainersInvoice
          ? lines
              .map(
                (line) =>
                  formRules.quantity(line.quantity, { required: false, kind: "nonNegative" }) ||
                  formRules.amount(line.price, { required: false, kind: "nonNegative" }),
              )
              .find(Boolean) || null
          : null);

      if (editError) {
        toast.error(editError);
        return;
      }
    }

    try {
      const body = buildInvoiceUpdateBody({
        form,
        lines,
        containerLines,
        rowVersion,
      });

      await updateInvoice({
        id,
        ...body,
      }).unwrap();

      toast.success(t("تم حفظ التعديلات بنجاح"));

      navigate(`/dashboard/sales/${id}`);
    } catch (error) {
      toast.error(
        error?.data?.detail ||
          error?.data?.title ||
          t("حدث خطأ أثناء حفظ التعديلات، حاول تاني"),
      );
    }
  };

  // =========================================================
  // Loading
  // =========================================================

  if (isLoading || !form) {
    return (
      <div className="space-y-3">
        <div className="h-8 w-48 rounded bg-ink-400/10 animate-pulse" />

        <div className="h-40 rounded-2xl bg-ink-400/5 animate-pulse" />

        <div className="h-64 rounded-2xl bg-ink-400/5 animate-pulse" />
      </div>
    );
  }

  // =========================================================
  // Error
  // =========================================================

  if (isError) {
    return (
      <div className="text-center py-14 border border-dashed border-negative/25 bg-negative/[0.02] rounded-2xl">
        <AlertCircle size={32} className="mx-auto text-negative/70 mb-3" />

        <p className="text-ink-900 font-medium mb-1">{t("تعذر تحميل الفاتورة")}</p>

        <Button variant="outline" onClick={refetch}>
          {t("إعادة المحاولة")}
        </Button>
      </div>
    );
  }

  // =========================================================
  // UI
  // =========================================================

  return (
    <div className="animate-fadeUp pb-24" dir={getDir()}>
      {/* =====================================================
          Header — sticky عشان زرار الحفظ يفضل ظاهر مع الاسكرول
          في فاتورة طويلة (أداء/UX)
      ====================================================== */}

      <div className="sticky top-0 z-10 flex items-center justify-between mb-5 bg-ink-50/95 backdrop-blur py-2 -mx-1 px-1">
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded-lg text-ink-400 hover:bg-ink-400/5"
          >
            <ArrowRight size={18} />
          </button>

          <div>
            <h1 className="font-display text-2xl font-bold text-ink-900">
              {t("تعديل الفاتورة #")}{invoice.invoiceNumber}
            </h1>

            {invoice.paymentStatus && (
              <span className="inline-flex items-center text-[0.6875rem] font-medium text-ink-400 bg-ink-400/10 rounded-full px-2 py-0.5 mt-1">
                {paymentStatusLabels[invoice.paymentStatus] ||
                  invoice.paymentStatus}
                {" · "}
                {t("متبقي:")}{" "}
                {Number(invoice.remainingAmount || 0).toLocaleString(
                  getLocale(),
                )}{" "}
                {invoice.currency}
              </span>
            )}
          </div>
        </div>

        <Button
          onClick={handleSubmit}
          disabled={isSaving || isFiscalYearReadOnly}
        >
          <Save size={16} />

          {isSaving ? t("جاري الحفظ...") : t("حفظ التعديلات")}
        </Button>
      </div>

      {isFiscalYearReadOnly && (
        <ReadOnlyFiscalYearBanner fiscalYear={fiscalYear} />
      )}

      {/* =====================================================
          بيانات الفاتورة الأساسية
      ====================================================== */}

      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 mb-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {/* نوع الفاتورة */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("نوع الفاتورة")}
            </label>

            <CompactSelect
              options={invoiceTypeOptions}
              value={form.invoiceType}
              onChange={(v) => setField("invoiceType", v)}
            />
          </div>

          {/* طريقة الدفع */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("طريقة الدفع")}
            </label>

            <CompactSelect
              options={paymentTermOptions}
              value={form.paymentTerm}
              onChange={(v) => setField("paymentTerm", v)}
            />
          </div>

          {/* تاريخ الفاتورة */}
          <Input
            type="date"
            label={t("تاريخ الفاتورة")}
            value={form.invoiceDate}
            onChange={(e) => setField("invoiceDate", e.target.value)}
          />

          {/* تاريخ الاستحقاق */}
          <Input
            type="date"
            label={t("تاريخ الاستحقاق")}
            value={form.dueDate}
            onChange={(e) => setField("dueDate", e.target.value)}
          />

          {/* العميل / المورد */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("العميل / المورد")}
            </label>

            <CompactSelect
              options={partyOptions}
              value={form.businessPartnerId}
              onChange={(v) => setField("businessPartnerId", v)}
              isLoading={isLoadingParties}
            />
          </div>

          {/* المخزن */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {isContainersInvoice ? t("مخزن العبوات") : t("المخزن")}
            </label>

            {isContainersInvoice ? (
              <div className="w-full rounded-lg border border-ink-400/10 px-3 py-2 text-sm bg-ink-400/5 text-ink-700 min-h-[38px] flex items-center">
                {isLoadingPartyContainerStore ? (
                  <span className="h-3.5 w-24 rounded bg-ink-400/10 animate-pulse" />
                ) : (
                  containerStoreName || "—"
                )}
              </div>
            ) : (
              <CompactSelect
                options={storeOptions}
                value={form.storeId}
                onChange={(v) => setField("storeId", v)}
                isLoading={isLoadingStores}
              />
            )}
          </div>

          {/* مخزن العبوات */}
          {!isContainersInvoice && (
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("مخزن العبوات")}
            </label>

            <div className="w-full rounded-lg border border-ink-400/10 px-3 py-2 text-sm bg-ink-400/5 text-ink-700 min-h-[38px] flex items-center">
              {isLoadingPartyContainerStore ? (
                <span className="h-3.5 w-24 rounded bg-ink-400/10 animate-pulse" />
              ) : (
                containerStoreName || "—"
              )}
            </div>

            <p className="text-[0.6875rem] text-ink-400 mt-1">
              {t("بيتحدد تلقائيًا حسب العميل المختار")}
            </p>
          </div>
          )}

          {/* البلد */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("البلد")}
            </label>

            <CompactSelect
              options={countryOptions}
              value={form.countryId}
              onChange={(v) => setField("countryId", v)}
              isLoading={isLoadingCountries}
            />
          </div>

          {/* السائق الأساسي */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("السائق")}
            </label>

            <CompactSelect
              options={driverOptions}
              value={form.driverId}
              onChange={(v) => setField("driverId", v)}
              isLoading={isLoadingDrivers}
            />
          </div>

          {/* السائق الفعلي */}
          <Input
            label={t("السائق الفعلي")}
            value={form.actualDriverName}
            onChange={(e) => setField("actualDriverName", e.target.value)}
            placeholder={t("اسم السائق الفعلي")}
          />

          {/* رقم السيارة */}
          <Input
            label={t("رقم السيارة")}
            value={form.vehicleNumber}
            onChange={(e) => setField("vehicleNumber", e.target.value)}
          />

          {/* كود فاتورة التصدير */}
          <Input
            label={t("كود فاتورة التصدير")}
            value={form.exportInvoiceCode}
            onChange={(e) => setField("exportInvoiceCode", e.target.value)}
          />

          {/* رقم فاتورة الشريك */}
          <Input
            label={t("رقم فاتورة الشريك")}
            value={form.partnerInvoiceNo}
            onChange={(e) => setField("partnerInvoiceNo", e.target.value)}
          />

          {/* تصنيف الأصناف */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("تصنيف الأصناف")}
            </label>

            <CompactSelect
              options={itemsCategoryOptions}
              value={form.itemsCategoryId}
              onChange={(v) => setField("itemsCategoryId", v)}
              isLoading={isLoadingCategories}
              placeholder={t("اختياري")}
            />
          </div>

          {/* محتوى الفاتورة */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("محتوى الفاتورة")}
            </label>

            <CompactSelect
              options={invoiceContentTypeOptions}
              value={form.contentType}
              onChange={handleContentTypeChange}
            />
          </div>

          {/* سعر الصرف */}
          <Input
            type="number"
            label={t("سعر الصرف")}
            value={form.exchangeRate}
            onChange={(e) => setField("exchangeRate", e.target.value)}
          />

          {/* العملة */}
          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("العملة")}
            </label>

            <div className="w-full rounded-lg border border-ink-400/10 px-3 py-2 text-sm bg-ink-400/5 text-ink-700 min-h-[38px] flex items-center">
              {currencyLabels[invoice.currency] || invoice.currency}
            </div>
          </div>
        </div>

        {/* الدفع */}
        {hasPayment && (
          <div className="mt-4 pt-4 border-t border-ink-400/10 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {/* الخزنة */}
            <div>
              <label className="block mb-1.5 text-sm font-medium text-ink-900">
                {t("الخزنة")} <span className="text-negative">*</span>
              </label>

              <CompactSelect
                options={cashboxOptions}
                value={form.cashboxId}
                onChange={handleCashboxChange}
                placeholder={t("اختر الخزنة")}
              />
            </div>

            {/* سعر صرف الخزنة */}
            <Input
              type="number"
              label={t("سعر صرف الخزنة")}
              value={form.cashboxExchangeRate}
              onChange={(e) => setField("cashboxExchangeRate", e.target.value)}
            />
          </div>
        )}

        {/* الملاحظات */}
        <div className="mt-3">
          <Input
            label={t("ملاحظات عامة")}
            value={form.notes}
            maxLength={FORM_LIMITS.notes}
            onChange={(e) => setField("notes", e.target.value)}
          />
        </div>

        {/* وزن البسكال */}
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Input
            type="number"
            label={t("وزن البسكال")}
            value={form.wbWeight}
            onChange={(e) => setField("wbWeight", e.target.value)}
          />

          <Input
            type="number"
            label={t("فرق الميزان")}
            value={form.wbScaleDifference}
            onChange={(e) => setField("wbScaleDifference", e.target.value)}
          />

          <Input
            type="number"
            label={t("الخصم")}
            value={form.wbDiscount}
            onChange={(e) => setField("wbDiscount", e.target.value)}
          />

          <div>
            <label className="block mb-1.5 text-sm font-medium text-ink-900">
              {t("الإجمالي")}
            </label>

            <div className="w-full rounded-lg border border-ink-400/10 px-3 py-2 text-sm num bg-ink-400/5 text-ink-700 min-h-[38px] flex items-center">
              {displayWbTotal.toLocaleString(getLocale(), { maximumFractionDigits: 2 })}
            </div>

            <p className="text-[0.6875rem] text-ink-400 mt-1">{t("بيتحسب تلقائيًا")}</p>
          </div>
        </div>
      </div>

      {/* =====================================================
          أصناف الفاتورة
      ====================================================== */}

      {!isContainersInvoice && (
      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-display font-bold text-ink-900">{t("الأصناف")}</h3>

            <p className="text-[0.6875rem] text-ink-400 mt-1">
              {t("يمكن أن يكون السطر مرتبطًا بصنف من المخزون أو صنفًا يدويًا غير موجود بالمخزون.")}
            </p>
          </div>

          <Button variant="outline" onClick={addLine} disabled={isSaving}>
            <Plus size={15} />
            {t("إضافة صنف")}
          </Button>
        </div>

        <div className="overflow-x-auto custom-scroll">
          <table className="w-full text-start border-collapse min-w-[1050px]">
            <thead>
              <tr className="bg-ink-400/5 text-xs text-ink-400">
                <th className="p-2.5 font-medium">#</th>

                <th className="p-2.5 font-medium">{t("الصنف")}</th>

                <th className="p-2.5 font-medium">{t("العدد بالمخزن")}</th>

                <th className="p-2.5 font-medium">{t("الوحدة")}</th>

                <th className="p-2.5 font-medium">{t("العدد")}</th>

                <th className="p-2.5 font-medium">{t("وزن الوحدة")}</th>

                <th className="p-2.5 font-medium">{t("الكمية")}</th>

                <th className="p-2.5 font-medium">{t("سعر الكيلو")}</th>

                <th className="p-2.5 font-medium">{t("القيمة")}</th>

                <th className="p-2.5 font-medium">{t("ملاحظات")}</th>

                <th className="p-2.5"></th>
              </tr>
            </thead>

            <tbody>
              {lines.map((line, index) => (
                <InvoiceLineRow
                  key={line.sourceInvoiceLineId ?? line.id ?? index}

                  index={index}

                  line={line}

                  storeId={form.storeId}

                  invoiceDate={form.invoiceDate}

                  // =================================================
                  // دول مهمين جدًا
                  // =================================================

                  items={items}

                  itemOptions={itemOptions}

                  isLoadingItems={isLoadingItems || isFetchingItems}

                  isItemsError={isItemsError}

                  onChange={(newLine) => updateLine(index, newLine)}

                  onRemove={() => removeLine(index)}
                />
              ))}
            </tbody>
          </table>
        </div>

        {isReturnInvoice && (
          <p className="text-xs text-gold-600 bg-gold-50 rounded-lg px-3 py-2 mt-3">
            {t("فاتورة مرتجع — كل سطر محتاج يتربط بسطر الفاتورة الأصلي لو كان مرتجعًا من فاتورة سابقة.")}
          </p>
        )}
      </div>
      )}

      {/* =====================================================
          العبوات
      ====================================================== */}

      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-bold text-ink-900">
            {isContainersInvoice ? t("حركات العبوات") : t("العبوات")}
          </h3>

          <Button
            variant="outline"
            onClick={addContainerLine}
            disabled={isSaving}
          >
            <Plus size={15} />
            {t("إضافة عبوة")}
          </Button>
        </div>

        {isContainersInvoice && (
          <p className="text-xs text-primary-700 bg-primary-50/60 rounded-lg px-3 py-2 mb-3">
            {t("فاتورة عبوات فقط: مطلوب حركة عبوة واحدة على الأقل (صادر أو وارد)، ومفيش أصناف ولا قيمة مالية.")}
          </p>
        )}

        {containerLines.length > 0 && (
          <div className="overflow-x-auto custom-scroll">
            <table className="w-full text-start border-collapse min-w-[500px]">
              <thead>
                <tr className="bg-ink-400/5 text-xs text-ink-400">
                  <th className="p-2.5 font-medium">#</th>

                  <th className="p-2.5 font-medium">{t("العبوة")}</th>

                  <th className="p-2.5 font-medium">{t("صادر")}</th>

                  <th className="p-2.5 font-medium">{t("وارد")}</th>

                  <th className="p-2.5"></th>
                </tr>
              </thead>

              <tbody>
                {containerLines.map((line, index) => (
                  <ContainerLineRow
                    key={line.id ?? index}

                    index={index}

                    line={line}

                    onChange={(updated) => updateContainerLine(index, updated)}

                    onRemove={() => removeContainerLine(index)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =====================================================
          الملخص المالي
      ====================================================== */}

      <div className="bg-white rounded-2xl border border-ink-400/10 shadow-card p-4">
        <h3 className="font-display font-bold text-ink-900 mb-3">
          {t("الملخص المالي")}
        </h3>

        {isContainersInvoice && (
          <p className="text-xs text-primary-700 bg-primary-50/60 rounded-lg px-3 py-2 mb-3">
            {t("فاتورة عبوات فقط — بدون قيمة مالية، عشان كده مفيش خصم أو مدفوع.")}
          </p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {!isContainersInvoice && (
            <>
              {/* الخصم */}
              <Input
                type="number"
                label={t("الخصم")}
                value={form.discountAmount}
                onChange={(e) =>
                  setField("discountAmount", Number(e.target.value) || 0)
                }
              />

              {/* المدفوع */}
              <Input
                type="number"
                label={t("المدفوع")}
                value={form.paidAmount}
                onChange={(e) =>
                  setField("paidAmount", Number(e.target.value) || 0)
                }
              />
            </>
          )}

          {/* الإجمالي */}
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("الإجمالي (تقديري)")}</p>

            <p className="num font-bold text-ink-900">
              {displayTotal.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {invoice.currency}
            </p>
          </div>

          {/* المتبقي */}
          <div>
            <p className="text-xs text-ink-400 mb-1">{t("المتبقي (تقديري)")}</p>

            <p
              className={`num font-bold ${
                displayRemaining > 0 ? "text-negative" : "text-positive"
              }`}
            >
              {displayRemaining.toLocaleString(getLocale(), { maximumFractionDigits: 2 })} {invoice.currency}
            </p>
          </div>
        </div>

        <p className="text-[0.6875rem] text-ink-400 mt-2">
          {t("القيم دي تقديرية للعرض بس — القيم الفعلية زي المخزون والتكاليف بيحسبها السيرفر بعد الحفظ.")}
        </p>
      </div>
    </div>
  );
}
