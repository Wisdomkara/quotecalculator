import { BorderBeam } from "@/components/ui/border-beam";
import { ThemeToggle } from "./theme-provider";

const services = [
  "Water Engineering",
  "Building Construction",
  "Agro-Allied",
  "Marine Works",
  "Building Materials",
  "General Contractor",
  "Importer / Exporter",
];

export default function ComingSoonPage() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center px-4 py-12 text-[#16263a]">
      <div className="fixed right-4 top-4 z-20">
        <ThemeToggle variant="header" />
      </div>

      <div className="w-full max-w-2xl">
        <BorderBeam size="md" colorVariant="colorful" borderRadius={24} className="block w-full">
          <section className="arch-card panel-enter overflow-hidden rounded-3xl">
            <div className="brand-rule w-full" aria-hidden="true" />
            <div className="p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#0f3b6e] text-white shadow-sm"
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
                    </svg>
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[#e04826]">RC 1563814</p>
                    <p className="text-sm font-bold text-[#0f3b6e]">Crystal Water Engineering Services Ltd</p>
                  </div>
                </div>
                <span className="rounded-full border border-[#f5ccc4] bg-[#fff1ed] px-3 py-1 text-[11px] font-bold uppercase tracking-[.14em] text-[#e04826]">
                  Website Coming Soon
                </span>
              </div>

              <h1 className="mt-7 text-3xl font-bold leading-tight tracking-tight text-[#0f3b6e] sm:text-4xl">
                Our new website is on the way.
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-[#5c6a78] sm:text-base">
                We are building a better online home for Crystal Water Engineering Services Ltd. In the meantime, you can reach our Head Office or Branch Office directly using the details below.
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {services.map((service) => (
                  <span
                    key={service}
                    className="rounded-full border border-[#e3e1da] bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#2d3e50]"
                  >
                    {service}
                  </span>
                ))}
              </div>

              <div className="mt-7 grid gap-4 border-t border-[#eceae4] pt-6 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#e7e5de] bg-[#faf9f6] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#e04826]">Head Office</p>
                  <p className="mt-2 text-sm font-semibold leading-relaxed text-[#16263a]">
                    No. 1 Beside Ganaja Roundabout, Lokoja–Ajaokuta Road, Lokoja.
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[#0f3b6e]">
                    Tel: <a href="tel:08035925718" className="hover:underline">08035925718</a>,{" "}
                    <a href="tel:07026030777" className="hover:underline">07026030777</a>
                  </p>
                </div>

                <div className="rounded-2xl border border-[#e7e5de] bg-[#faf9f6] p-4">
                  <p className="text-[11px] font-bold uppercase tracking-[.14em] text-[#e04826]">Branch Office</p>
                  <p className="mt-2 text-sm font-semibold leading-relaxed text-[#16263a]">
                    Beside Halims Hotel &amp; Towers, Ganaja Junction, Lokoja.
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[#0f3b6e]">
                    Tel: <a href="tel:08035925718" className="hover:underline">08035925718</a>,{" "}
                    <a href="tel:08111237770" className="hover:underline">08111237770</a>
                  </p>
                </div>
              </div>

              <p className="mt-7 text-center text-xs font-semibold italic text-[#6d7b89]">
                &ldquo;Water is Life&rdquo; — Revelation 22:1
              </p>
            </div>
          </section>
        </BorderBeam>
      </div>
    </main>
  );
}
