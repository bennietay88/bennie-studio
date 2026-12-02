import { test, expect } from "@playwright/test";
const industries=["renovation","dental","accounting","restaurant","software","wellness","photography","retail","education","it"];
test("design lab compares actual renderer outputs",async({page})=>{
 await page.goto("/design-lab");
 await expect(page.getByRole("heading",{name:"One business brief. Three design directions."})).toBeVisible();
 await page.getByRole("combobox",{name:"Business type"}).selectOption("dental");
 await page.getByRole("button",{name:/Concept 2/}).click();
 await expect(page.locator("iframe")).toHaveAttribute("src","/design-lab/preview/dental/1");
 await expect(page.frameLocator("iframe").locator(".bt-website-renderer")).toBeVisible();
 await page.getByRole("button",{name:"Mobile",exact:true}).click();
 await expect(page.locator("iframe")).toHaveCSS("max-width","390px");
 await expect(page.getByRole("link",{name:"Use this direction"})).toHaveAttribute("href",/designPack=editorial_authority/);
});
for(const industry of industries)for(const index of [0,1,2]){
 test("visual baseline "+industry+" "+index,async({page},info)=>{
  test.skip(process.env.DESIGN_MATRIX!=="1" && !(industry==="renovation"&&index===0),"Full 30-concept matrix is opt-in");
  await page.goto("/design-lab/preview/"+industry+"/"+index);
  const renderer=page.locator(".bt-website-renderer");
  await expect(renderer).toBeVisible();
  await expect(page.getByText("Illustrative design study · Not a real customer website · Forms are simulated",{exact:true})).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  await expect(renderer).not.toContainText(/Evidence before claims|Customer proof slots stay empty|The website structure is designed to answer/);
  await expect(renderer.locator("h1").first()).toBeVisible();
  const broken=await renderer.locator("img").evaluateAll(images=>images.filter(node=>{const img=node as HTMLImageElement;return img.complete&&img.naturalWidth===0&&Boolean(img.currentSrc);}).map(node=>(node as HTMLImageElement).currentSrc));
  expect(broken).toEqual([]);
  expect(overflow).toBeLessThanOrEqual(2);
  await info.attach(industry+"-"+index+"-"+info.project.name,{body:await page.screenshot({fullPage:true,animations:"disabled"}),contentType:"image/png"});
 });
}
