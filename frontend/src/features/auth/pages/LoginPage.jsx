import { useEffect } from "react";
import { useSelector } from "react-redux";
import { Navigate, useNavigate } from "react-router-dom";
import { useGetSetupStatusQuery } from "../../setup/setupApi";
import {
  Building2,
  CheckCircle2,
  Shield,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import CompanySelect from "../components/CompanySelect";
import LoginForm from "../components/LoginForm";
import { DevSquadInline } from "../../../shared/components/brand/DevSquadCard";

import { t } from "../../../i18n";
import { getDir } from "../../../i18n";
const features = [
  { icon: Building2, text: t("إدارة عدد غير محدود من الشركات من حساب واحد") },
  { icon: TrendingUp, text: t("تقارير مالية دقيقة ولحظية لكل شركة") },
  { icon: Shield, text: t("بياناتك محمية ومعزولة بالكامل بين الشركات") },
];

const HOME_ROLES = ["Admin", "Accountant"];

const getDefaultRoute = (roles = []) => {
  const normalizedRoles = Array.isArray(roles)
    ? roles.map((role) => String(role).toLowerCase())
    : [];

  const hasHomeAccess = HOME_ROLES.some((role) =>
    normalizedRoles.includes(role.toLowerCase()),
  );

  return hasHomeAccess ? "/dashboard" : "/dashboard/sales";
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { data: setupStatus } = useGetSetupStatusQuery();

  const { requiresCompanySelection, isAuthenticated, roles } = useSelector(
    (state) => state.auth,
  );

  useEffect(() => {
    if (isAuthenticated) {
      navigate(getDefaultRoute(roles), { replace: true });
    }
  }, [isAuthenticated, roles, navigate]);

  if (setupStatus?.requiresSetup) {
    return <Navigate to="/setup" replace />;
  }

  return (
    <main
      dir={getDir()}
      className="relative isolate h-[100dvh] w-full overflow-y-auto overflow-x-hidden bg-paper text-ink-900"
    >
      <div className="flex min-h-full w-full overflow-hidden lg:flex-row">
        <section className="relative hidden min-h-[34rem] min-w-0 overflow-hidden bg-primary-500 lg:flex lg:w-[43%] lg:shrink-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div
              className="absolute inset-0 opacity-[0.065]"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 2px 2px, white 1px, transparent 0)",
                backgroundSize: "28px 28px",
              }}
            />
            <div className="absolute -start-32 -top-32 h-72 w-72 rounded-full border border-white/[0.08]" />
            <div className="absolute -start-20 -top-20 h-48 w-48 rounded-full border border-dashed border-white/[0.08] motion-safe:animate-[spin_45s_linear_infinite]" />
            <div className="absolute -bottom-40 -end-40 h-[520px] w-[520px] rounded-full border-2 border-white/[0.07]" />
            <div className="absolute -bottom-24 -end-24 h-80 w-80 rounded-full border border-dashed border-white/[0.08] motion-safe:animate-[spin_55s_linear_infinite_reverse]" />
            <span className="absolute start-[18%] top-[34%] h-2 w-2 rounded-full bg-white/30 motion-safe:animate-pulse" />
            <span className="absolute start-[32%] top-[62%] h-1.5 w-1.5 rounded-full bg-white/20 motion-safe:animate-pulse [animation-delay:700ms]" />
            <span className="absolute end-[22%] top-[22%] h-1.5 w-1.5 rounded-full bg-white/20 motion-safe:animate-pulse [animation-delay:1200ms]" />
            <div className="absolute inset-0 bg-gradient-to-br from-white/[0.04] via-transparent to-black/[0.08]" />
          </div>

          <div className="relative z-10 flex min-h-full w-full flex-col justify-between overflow-hidden px-8 py-6 xl:px-12 xl:py-8">
            <div className="motion-safe:animate-[fadeDown_0.6s_ease-out_both]">
              <span className="font-display text-lg font-bold text-white">
                {t("نظام الدفتر")}
              </span>
              <p className="mt-1 text-[0.625rem] font-medium text-white/40">
                {t("الإدارة المالية الذكية")}
              </p>
            </div>

            <div className="my-auto min-h-0 max-w-xl py-5 xl:py-7">
              <div className="mb-3.5 inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1.5 text-[0.625rem] font-medium text-white/70 backdrop-blur-sm motion-safe:animate-[fadeUp_0.55s_ease-out_100ms_both]">
                <Sparkles size={12} className="text-gold-400" strokeWidth={2} />
                <span>{t("منصة محاسبية متكاملة")}</span>
              </div>

              <h1 className="font-display text-3xl font-bold leading-[1.55] tracking-tight text-white motion-safe:animate-[fadeUp_0.65s_ease-out_160ms_both] xl:text-4xl">
                {t("حساباتك،")}
                <br />
                <span className="text-white/90">{t("كل شركاتك،")} </span>
                <br />
                <span className="text-gold-400">{t("في مكان واحد.")}</span>
              </h1>

              <p className="mt-3.5 max-w-lg text-sm leading-6 text-white/55 motion-safe:animate-[fadeUp_0.7s_ease-out_220ms_both]">
                {t("إدارة محاسبية متكاملة تساعدك على متابعة أعمالك، شركاتك، وتقاريرك المالية من مكان واحد بكل وضوح وثقة.")}
              </p>

              <div className="mt-6 space-y-2">
                {features.map(({ icon: Icon, text }, index) => (
                  <div
                    key={text}
                    style={{ animationDelay: `${index * 90 + 300}ms` }}
                    className="group flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.035] px-3 py-2.5 backdrop-blur-sm transition-[transform,background-color,border-color] duration-300 hover:translate-x-1 hover:border-white/10 hover:bg-white/[0.07] motion-safe:animate-[fadeUp_0.55s_ease-out_both]"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 transition-transform duration-300 group-hover:scale-105">
                      <Icon
                        size={16}
                        className="text-gold-400"
                        strokeWidth={1.8}
                      />
                    </span>
                    <span className="min-w-0 text-xs leading-5 text-white/75">
                      {text}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-4 border-t border-white/10 pt-3.5">
              <div className="flex min-w-0 items-center gap-2 text-[0.625rem] text-white/40">
                <CheckCircle2 size={13} className="shrink-0 text-gold-400" />
                <span className="truncate">
                  {t("متوافق مع المعايير المحاسبية المصرية")}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-white/35">
                <DevSquadInline tone="light" className="me-2" />
                <a
                  href="https://dev-squad-orpin.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={[
                    "group flex items-center gap-2.5",
                    "rounded-lg px-2 py-2",
                    "transition-colors duration-200",
                    "hover:bg-white/[0.04]",
                    "outline-none",
                    "focus-visible:ring-2",
                    "focus-visible:ring-gold-500/40",
                  ].join(" ")}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-md border border-white/[0.08] bg-white/[0.035]">
                    <img
                      src="/logo.jpg"
                      alt="Dev Squad Solutions"
                      className="h-full w-full object-contain opacity-80 transition-opacity group-hover:opacity-100"
                    />
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.625rem] font-semibold text-white/55 transition-colors group-hover:text-white/75">
                      Dev Squad Solutions
                    </span>
                    <span className="mt-0.5 block text-[0.5rem] text-white/35">
                      © {new Date().getFullYear()} {t("جميع الحقوق محفوظة")}
                    </span>
                  </span>

                  <span className="text-[0.6875rem] text-white/30 transition-colors group-hover:text-gold-400">
                    ↗
                  </span>
                </a>
              </div>
            </div>
          </div>
        </section>

        <section className="relative flex min-h-full min-w-0 flex-1 items-center justify-center overflow-hidden bg-paper px-4 py-4 sm:px-6 lg:px-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -end-32 -top-32 h-64 w-64 rounded-full bg-primary-500/[0.035] blur-3xl"
          />

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-32 -start-32 h-72 w-72 rounded-full bg-primary-500/[0.035] blur-3xl"
          />

          <div className="relative z-10 flex max-h-full w-full min-w-0 max-w-[500px] flex-col justify-center">
            <div className="mb-4 shrink-0 text-center motion-safe:animate-[fadeDown_0.5s_ease-out_both] lg:hidden">
              <h1 className="font-display text-2xl font-bold text-primary-500">
                {t("نظام الدفتر")}
              </h1>
              <p className="mt-1 text-[0.625rem] text-ink-400">
                {t("الإدارة المالية الذكية")}
              </p>
            </div>

            <div className="min-w-0 overflow-hidden rounded-2xl border border-ink-200/70 bg-white p-5 shadow-card motion-safe:animate-[cardIn_0.55s_cubic-bezier(0.22,1,0.36,1)_both] sm:p-6">
              <div className="mb-4">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary-500" />
                  <span className="text-[0.625rem] font-medium text-ink-400">
                    {requiresCompanySelection
                      ? t("اختيار الشركة")
                      : t("تسجيل الدخول")}
                  </span>
                </div>

                <h2 className="font-display text-lg font-bold tracking-tight text-ink-900">
                  {requiresCompanySelection
                    ? t("اختر الشركة")
                    : t("مرحبًا بك مجددًا")}
                </h2>

                <p className="mt-1 text-[0.625rem] leading-5 text-ink-400">
                  {requiresCompanySelection
                    ? t("اختر الشركة التي تريد العمل عليها")
                    : t("سجّل دخولك للوصول إلى لوحة التحكم")}
                </p>
              </div>

              <div className="min-w-0">
                {requiresCompanySelection ? <CompanySelect /> : <LoginForm />}
              </div>

              <div className="mt-4 flex items-center justify-center gap-1.5 text-[0.5625rem] text-ink-300">
                <Shield size={11} className="shrink-0" />
                <span>{t("بياناتك محمية وآمنة")}</span>
              </div>
            </div>

            <DevSquadInline className="mt-3 shrink-0" label={t("روابط الشركة")} />

            <div className="mt-3 flex shrink-0 items-center justify-center gap-1 text-[0.5625rem] text-ink-600 dark:text-white/70 motion-safe:animate-[fadeUp_0.5s_ease-out_300ms_both]">
              <span>© {new Date().getFullYear()}</span>
              <span>{t("نظام الدفتر")}</span>
              <span>•</span>
              <span>DEV Squad Solutions</span>
            </div>
          </div>
        </section>
      </div>

      <style>{`
        @keyframes fadeUp {
          from {
            opacity: 0;
            transform: translate3d(0, 10px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }

        @keyframes fadeDown {
          from {
            opacity: 0;
            transform: translate3d(0, -8px, 0);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0);
          }
        }

        @keyframes cardIn {
          from {
            opacity: 0;
            transform: translate3d(0, 10px, 0) scale(0.99);
          }
          to {
            opacity: 1;
            transform: translate3d(0, 0, 0) scale(1);
          }
        }

        @media (max-height: 680px) {
          .login-page-content {
            transform: scale(0.96);
            transform-origin: center;
          }
        }

        @media (max-width: 1023px) and (max-height: 700px) {
          main {
            overflow-y: auto;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          *,
          *::before,
          *::after {
            animation-duration: 0.01ms !important;
            animation-delay: 0ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>
    </main>
  );
}
