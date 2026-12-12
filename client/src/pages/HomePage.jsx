import Hero from '../components/landing/Hero.jsx';
import MakerTypes from '../components/landing/MakerTypes.jsx';
import HowItWorks from '../components/landing/HowItWorks.jsx';
import ForMakers from '../components/landing/ForMakers.jsx';

// The ArchMakers landing page. Header and footer come from the layout in App.jsx.
export default function HomePage() {
  return (
    <>
      <Hero />
      <MakerTypes />
      <HowItWorks />
      <ForMakers />
    </>
  );
}
