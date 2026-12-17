// 題型模組：who_said（四選一）。新增題型不影響既有題型（D-013）。
import { choice } from "./_common.js";
export default { render: (box, item, done) => choice(box, item, done) };
