import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

export function DemoStudioConversion() {
  return (
    <section
      data-testid="studio-conversion"
      aria-labelledby="studio-conversion-title"
      className="bg-[#172b32] px-5 py-12 text-white sm:px-10 sm:py-16"
    >
      <div className="mx-auto grid max-w-7xl gap-8 border-t border-white/20 pt-7 md:grid-cols-[1fr_auto] md:items-end">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[.2em] text-[#b7d8cf]">A website by Bennie Studio</p>
          <h2 id="studio-conversion-title" className="mt-4 max-w-[17ch] text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-5xl">
            Want a site like this?
          </h2>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-white/85 sm:text-base">
            Compare website plans or tell Bennie Studio which parts of this design would work for your business.
          </p>
          <p className="mt-4 text-xs leading-5 text-white/85">
            These portfolio samples are independent design concepts. Their sample enquiry, booking and checkout interactions do not submit real information.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link
            to="/pricing"
            className="inline-flex min-h-12 items-center gap-3 bg-white px-6 py-3 text-sm font-bold text-[#172b32] transition hover:bg-[#d7e9e3]"
          >
            View plans <ArrowUpRight size={16} />
          </Link>
          <Link to="/contact" className="inline-flex min-h-12 items-center px-3 font-semibold text-white underline">Talk to us</Link>
          <Link
            to="/portfolio"
            className="inline-flex min-h-12 items-center gap-2 border border-white/35 px-5 py-3 text-sm font-semibold text-white transition hover:border-white"
          >
            More work <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </section>
  );
}
