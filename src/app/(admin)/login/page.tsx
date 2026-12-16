import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ confirmado?: string }> }) {
  const confirmed = (await searchParams).confirmado === "1";
  return <LoginForm confirmed={confirmed} />;
}
