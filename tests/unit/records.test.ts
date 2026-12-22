import { expect, it } from "vitest";
import { readRecords } from "../../packages/core/records";
const fields = ["text", "number", "boolean"].map((type) => ({
  type,
  label: type,
  required: false,
}));
it("reads BOM, quotes, embedded newlines, decimals, booleans and empty cells", () => {
  expect(
    readRecords(
      '\uFEFFtext,number,boolean\r\n"Hi, ""there""\nagain",-1.2,true\r\nEmpty,,\r\n',
      fields,
    ),
  ).toEqual([
    ['Hi, "there"\nagain', -1.2, true],
    ["Empty", null, null],
  ]);
});
it("rejects reordered columns, broken quotes, invalid types and oversized batches", () => {
  for (const text of [
    "boolean,number,text\nx,1,true",
    'text,number,boolean\n"open,1,true',
    "text,number,boolean\nx,0xf,false",
    "text,number,boolean\nx,2,maybe",
    "text,number,boolean\n" + "a,1,true\n".repeat(41),
  ])
    expect(() => readRecords(text, fields)).toThrow();
});
