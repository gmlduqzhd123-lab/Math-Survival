module.exports=async (page,action='click')=>{
 await page.locator('#mainMenuBtn')[action]();
 await page.locator('#confirmNewAdventure')[action]();
};
