import { render } from 'preact';
import { App } from './App';
import { Switcher } from './components/Switcher';
import './styles.css';

const root = document.getElementById('app');
if (!root) throw new Error('#app not found');
// The account switcher's panel is a page of its own, in a view above the service pages (see
// main/index.ts): it is the same bundle, told apart by the address.
render(location.hash === '#switcher' ? <Switcher /> : <App />, root);
