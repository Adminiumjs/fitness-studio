/**
 * The start of the app's own pages. The member side and the staff side are not built yet: until they are, the page says
 * so and nothing more. The tables, roles and doors they will stand on are `src/manifest/`.
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

const mount = document.getElementById("root");
if (mount === null) throw new Error("Missing #root: check index.html");

createRoot(mount).render(
  <StrictMode>
    <main>
      <h1>Fitness Studio</h1>
      <p>This app is being built. Its screens are not here yet.</p>
    </main>
  </StrictMode>,
);
