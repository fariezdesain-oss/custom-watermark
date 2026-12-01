export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-12">
      <section
        className="rounded-2xl border-2 border-[#1D1A4A] bg-white p-8"
        style={{ boxShadow: "6px 7px 0 #B8B3FF" }}
      >
        <h1
          className="text-3xl font-bold tracking-tight text-[#1D1A4A]"
          style={{ fontFamily: "var(--vk-font-display)" }}
        >
          Watermark Studio
        </h1>
        <p className="mt-3 text-base text-[#524B69]">
          Fondasi proyek Next.js App Router, Tailwind CSS v4, TypeScript strict,
          dan pengujian siap digunakan. Halaman awal dan modul aplikasi akan
          dibangun pada task implementasi berikutnya.
        </p>
      </section>
    </main>
  );
}
