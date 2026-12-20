import { Footer } from '@/components/Chrome';
import { Masthead } from '@/components/Masthead';
import { Workspace } from '@/components/Workspace';

export default function HomePage() {
  return (
    <>
      <Masthead />
      <main id="main">
        <Workspace />
      </main>
      <Footer />
    </>
  );
}
