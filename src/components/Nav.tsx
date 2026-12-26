/** Bottom tab bar on phones; the same links become a sidebar on wide screens (see app.css). */
import { href, type Route } from '../router';
import { SunMark } from './brand/SunMark';
import { Wordmark } from './brand/Wordmark';
import { HomeIcon, PersonIcon, StatsIcon } from './Icons';

const tabs = [
  { name: 'home', label: 'Home', to: href.home, Icon: HomeIcon },
  { name: 'stats', label: 'Statistics', to: href.stats, Icon: StatsIcon },
  { name: 'settings', label: 'Settings', to: href.settings, Icon: PersonIcon },
] as const;

export function Nav({ route }: { route: Route }) {
  const links = (withIcons: boolean) =>
    tabs.map(({ name, label, to, Icon }) => (
      <a key={name} href={to} aria-current={route.name === name ? 'page' : undefined}>
        {withIcons && (name === 'home' ? <HomeIcon filled={route.name === 'home'} /> : <Icon />)}
        {label}
      </a>
    ));

  return (
    <>
      <nav className="sidebar" aria-label="Main">
        <div className="brand"><SunMark size={28} /><Wordmark size={24} /></div>
        {links(false)}
      </nav>
      <nav className="tabbar" aria-label="Main">{links(true)}</nav>
    </>
  );
}
