// Fades each page in on navigation. Fill mode "backwards" leaves no transform behind,
// so fixed overlays inside the page still cover the viewport.
export default function Template({ children }) {
  return <div className="ft-enter">{children}</div>;
}
