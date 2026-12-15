import { redirect } from 'next/navigation';
// Opt out of instant-navigation validation: this page only redirects.
export const instant = false;
export default function Home() {
  redirect('/dashboard');
}
