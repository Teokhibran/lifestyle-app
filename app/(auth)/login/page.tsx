import { InstallHint } from "@/components/InstallHint";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  const notice = error === "not_allowed" ? "This email can't sign in." : null;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[640px] flex-col justify-center px-6 pt-safe pb-safe">
      <div className="-mx-4 mb-4">
        <InstallHint />
      </div>
      <h1 className="mb-8 text-3xl font-semibold">Lifestyle</h1>
      <LoginForm notice={notice} />
    </main>
  );
}
