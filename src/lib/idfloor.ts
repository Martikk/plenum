/** Highest work order and invoice ids in use on the server (archived ones included), set from the bootstrap. New records
 *  are numbered above both this and everything loaded, so a new id never collides with an archived record. */
export const ID_FLOOR = { wo: 0, invoice: 0 };
/** Next id above every loaded record and the server's floor; 1 when there is nothing yet (a new company). */
export const nextIdAbove = (ids: number[], floor = 0) => ids.reduce((m, x) => (x > m ? x : m), floor) + 1;
