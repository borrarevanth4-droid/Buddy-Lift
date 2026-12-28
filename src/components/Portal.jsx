'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders a pop-up at the end of <body>, above everything else. Inside a page, a card with a blur or an
 * animation traps "fixed" pop-ups under the content that follows it, so the page showed through them.
 */
export default function Portal({ children }) {
  const [target, setTarget] = useState(null);
  useEffect(() => { setTarget(document.body); }, []);
  // data-modal-root: while it holds an open pop-up, globals.css stops the page behind from scrolling.
  return target ? createPortal(<div data-modal-root="">{children}</div>, target) : null;
}
