import {expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

export async function checkStorefrontCart({ownerContext,buyerContext,otherContext,adminContext,app,shot,width,rpc,scalar,quote,shop}) {
 const maker=await ownerContext.newPage(), customer=await buyerContext.newPage(), outsider=await otherContext.newPage();
 const errors=[];
 for(const page of [maker,customer,outsider]) {page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});}
 const names=[`Моти ${width}`,`Круассан ${width}`,`Зефир ${width}`];
 const image=await readFile(new URL('../tests/fixtures/pastry-tiramisu.jpg',import.meta.url));
 const items=[];
 try {
 await maker.goto(app+'/seller/cabinet?tab=settings');
 const receiving=maker.locator('#shop-fulfillment');
 await receiving.getByLabel('Есть бесплатный самовывоз').check();
 await receiving.getByLabel('Публичное место самовывоза').fill('Центр Волгограда, место встречи согласуем');
 await receiving.getByLabel('Есть доставка',{exact:true}).check();
 await receiving.getByLabel('Зона доставки в вашем городе').fill('Волгоград, Центральный район');
 await receiving.getByLabel('Кто доставляет',{exact:false}).selectOption('yandex_go');
 await receiving.getByLabel('Полная стоимость доставки',{exact:false}).fill('450');
 await receiving.getByRole('button',{name:'Сохранить получение'}).tap();
 await expect(receiving.getByRole('status')).toHaveText('Сохранено');
 await shot('shop-cart-receiving-owner',maker);
 const variants=[
  [{f:'Клубника',w:180,p:3,u:3,c:690},{f:'Клубника',w:360,p:6,u:6,c:1290},{f:'Манго',w:180,p:3,u:3,c:750}],
  [{f:'Классический',w:90,p:1,u:1,c:220},{f:'Миндальный',w:90,p:1,u:1,c:290}],
  [{f:'Ягодный',w:200,p:4,u:null,c:490},{f:'Ягодный',w:400,p:8,u:null,c:890}],
 ];
 for(let n=0;n<3;n++) {
  await maker.goto(app+'/seller/cabinet?tab=items');
  const create=maker.locator('details').filter({has:maker.locator('summary',{hasText:'Добавить изделие'})}).first();
  if(await create.getAttribute('open')===null)await create.locator('summary').first().tap();
  await create.getByLabel('Название',{exact:true}).fill(names[n]);
  await create.getByLabel('Описание',{exact:true}).fill('Настоящее подробное описание изделия для проверки корзины '+n);
  await create.getByLabel('Цена, ₽',{exact:true}).fill(String(variants[n][0].c));
  await create.getByRole('button',{name:'Создать черновик'}).tap();
  const item=maker.getByRole('article').filter({has:maker.getByRole('heading',{name:names[n],exact:true})});
  await item.getByLabel('Фото изделия',{exact:false}).setInputFiles({name:'pastry.jpg',mimeType:'image/jpeg',buffer:image});
  await item.getByRole('button',{name:'Загрузить фото'}).tap();await expect(item.getByRole('img')).toBeVisible();
  await item.getByText('Варианты изделия, цены и КБЖУ для «Купить»',{exact:false}).tap();
  for(const v of variants[n]) {
   const add=item.locator('details').filter({has:maker.locator('summary',{hasText:'＋ Добавить вариант'})}).last();
   if(await add.getAttribute('open')===null)await add.locator('summary').first().tap();
   await add.getByLabel('Вкус или начинка',{exact:true}).fill(v.f);
   await add.getByLabel('Вес, г',{exact:true}).fill(String(v.w));
   await add.getByLabel('Порций',{exact:true}).fill(String(v.p));
   if(v.u) await add.getByLabel('Штук в варианте',{exact:false}).fill(String(v.u));
   await add.getByLabel('Полная цена с упаковкой, ₽',{exact:true}).fill(String(v.c));
   await add.getByLabel('Состав именно этого варианта').fill('Мука, масло (молоко, сливки), сахар');
   await add.getByLabel('Аллергены',{exact:true}).fill('Молоко, глютен');
   await add.getByLabel('КБЖУ известны',{exact:false}).check();
   for(const [field,value] of [['Ккал',304],['Белки, г',5],['Жиры, г',16],['Углеводы, г',35]])await add.getByLabel(field,{exact:true}).fill(String(value));
   await add.getByRole('button',{name:'Сохранить вариант'}).tap();
   await expect(item.getByText(`${v.f} · ${v.w} г · ${v.c} ₽`,{exact:true})).toBeVisible();
  }
  await item.getByRole('button',{name:'Опубликовать',exact:true}).tap();await expect(item.getByText('На витрине',{exact:true})).toBeVisible();
  items.push(await scalar(`(select id from public.products where seller_id=${quote(shop)} and title=${quote(names[n])})`));
 }
 await customer.goto(app+'/catalog/manual-anna');
 await expect(customer.locator('.shop-grid .shop-description,.shop-grid .shop-macros')).toHaveCount(0);
 const title = customer.locator('.shop-heading h1');
 await expect(title).toHaveCSS('font-family', /Prata/);
 // The route streams its content. Wait for the local face after the heading is visible.
 await expect(title).toBeVisible();
 await expect.poll(() => title.evaluate(() => Array.from(document.fonts)
  .filter(face => face.status === 'loaded').map(face => face.family))).toContain('Prata');
 await expect(customer.locator('.shop-price').first()).toHaveCSS('font-family', /Manrope/);
 const buy = customer.getByRole('button', { name: 'Купить ' + names[0], exact: true });
 await expect(buy).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
 await expect(customer.locator('.shop')).toHaveCSS('background-color', 'rgb(250, 248, 245)');
 await customer.emulateMedia({ reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
 await shot('shop-cart-grid',customer);
 const dialog=customer.getByRole('dialog');
 for(let n=0;n<3;n++) {
  await customer.getByRole('button',{name:names[n],exact:true}).tap();
  await expect(dialog.getByText('Настоящее подробное описание изделия для проверки корзины '+n,{exact:true})).toBeVisible();
  await expect(dialog.locator('.shop-ingredients li')).toHaveCount(5);
  await expect(dialog.locator('.shop-allergy-warning')).toBeVisible();
  await expect(dialog.locator('.shop-macros')).toContainText('304 ккал');
  if (n === 0) {
   await expect(dialog.locator('fieldset.shop-step')).toHaveCSS('animation-name', width === 320 ? 'none' : 'shop-step-in');
   await expect(dialog.getByRole('button', {name:'В корзину',exact:true})).toHaveCSS('background-color','rgb(80, 53, 43)');
   for (const control of await dialog.locator('.shop-pill, .shop-quantity button').all()) {
    const box = await control.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44, 'Выбор доступен для касания');
   }
  }
  if(n===0)await dialog.getByLabel('Количество упаковок',{exact:true}).fill('2');
  if(n===1){await dialog.getByRole('radiogroup',{name:'Вкус',exact:true}).getByRole('radio',{name:'Миндальный',exact:true}).check();await dialog.getByLabel('Количество, шт.',{exact:true}).fill('3');}
  if(n===2){await dialog.getByRole('radiogroup',{name:'Вес',exact:true}).getByRole('radio',{name:'400 г',exact:true}).check();}
  await shot('shop-cart-product-'+n,customer);
  await dialog.getByRole('button',{name:'В корзину',exact:true}).tap();await expect(dialog).toBeHidden();
 }
 await customer.getByRole('button',{name:/^Корзина \(3\)/}).tap();
 await expect(dialog.locator('.shop-cart-line')).toHaveCount(3);
 await expect(dialog.locator('.shop-checkout-price')).toContainText('3 140');
 await shot('shop-cart-basket',customer);
 const mochi=dialog.locator('.shop-cart-line').filter({has:customer.getByRole('heading',{name:names[0],exact:true})});
 await mochi.getByLabel('Количество: '+names[0],{exact:true}).fill('3');
 await expect(dialog.getByRole('button',{name:'Выбрать дату',exact:true})).toBeEnabled();
 await mochi.getByLabel('Количество: '+names[0],{exact:true}).fill('2');
 await expect(dialog.getByRole('button',{name:'Выбрать дату',exact:true})).toBeEnabled();
 await customer.reload();await customer.getByRole('button',{name:/^Корзина \(3\)/}).tap();
 await expect(dialog.locator('.shop-cart-line')).toHaveCount(3);
 const blocked=await scalar('current_date+56'),day=await scalar('current_date+55');
 await rpc('set_day_limit',{p_day:blocked,p_slots:0});await rpc('set_day_limit',{p_day:day,p_slots:1});
 await dialog.getByRole('button',{name:'Выбрать дату',exact:true}).tap();
 await dialog.getByLabel('Дата получения').fill(blocked);
 await expect(dialog.getByRole('button',{name:'Далее — получение',exact:true})).toBeDisabled();
 await dialog.getByLabel('Дата получения').fill(day);
 await expect(dialog.getByRole('button',{name:'Далее — получение',exact:true})).toBeEnabled();
 const weekday=new Intl.DateTimeFormat('ru-RU',{weekday:'long',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
 await expect(dialog.getByText('Выбрано:',{exact:false})).toContainText(weekday);
 await shot('shop-cart-date',customer);
 await dialog.getByRole('button',{name:'Далее — получение',exact:true}).tap();
 await dialog.getByRole('radiogroup',{name:'Получение',exact:true}).getByRole('radio',{name:'Яндекс Go',exact:true}).check();
 await dialog.getByLabel('Адрес доставки',{exact:true}).fill('Волгоград, улица Мира, дом 10, квартира 5');
 await expect(dialog.locator('.shop-checkout-price')).toContainText('3 590');
 await dialog.getByRole('radiogroup',{name:'Получение',exact:true}).getByRole('radio',{name:'Самовывоз',exact:true}).check();await expect(dialog.locator('.shop-checkout-price')).toContainText('3 140');
 await dialog.getByRole('radiogroup',{name:'Получение',exact:true}).getByRole('radio',{name:'Яндекс Go',exact:true}).check();await expect(dialog.getByLabel('Адрес доставки',{exact:true})).toHaveValue('Волгоград, улица Мира, дом 10, квартира 5');
 await shot('shop-cart-delivery',customer);
 await dialog.getByRole('button',{name:'Проверить заказ',exact:true}).tap();
 await expect(dialog.getByTestId('shop-total')).toContainText('3 590');
 const almond=await scalar(`(select jsonb_build_object('id',id,'version',version,'details',details) from public.shop_options where product_id=${quote(items[1])} and details->>'filling'='Миндальный')`);
 await rpc('save_shop_option',{p_id:almond.id,p_product:items[1],p_version:almond.version,p_details:{...almond.details,price:30000},p_active:true});
 await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Отправить кондитеру',exact:true}).tap();
 await expect(dialog.getByRole('alert')).toContainText('изменились');
 assert.equal(await scalar(`(select count(*) from public.storefront_orders where seller_id=${quote(shop)})`),0);
 await dialog.getByRole('button',{name:'Обновить корзину',exact:true}).tap();
 await expect(dialog.getByRole('button',{name:'Выбрать дату',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'Выбрать дату',exact:true}).tap();
 await expect(dialog.getByRole('button',{name:'Далее — получение',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'Далее — получение',exact:true}).tap();
 await dialog.getByRole('button',{name:'Проверить заказ',exact:true}).tap();await expect(dialog.getByTestId('shop-total')).toContainText('3 620');
 await shot('shop-cart-review',customer);
 await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Отправить кондитеру',exact:true}).tap();
 await expect(dialog.getByRole('alert')).toContainText('Ответ не получен');
 assert.equal(await scalar(`(select count(*) from public.storefront_orders where seller_id=${quote(shop)})`),1);
 await dialog.getByRole('button',{name:'Отправить кондитеру',exact:true}).tap();
 await expect(dialog.getByRole('link',{name:'Открыть мой заказ',exact:true})).toBeVisible();
 const order=await scalar(`(select inquiry_id from public.storefront_orders where seller_id=${quote(shop)})`);
 const snap=await scalar(`(select snapshot from public.storefront_orders where inquiry_id=${quote(order)})`);
 assert.equal(snap.total,362000);assert.equal(snap.deliveryFee,45000);assert.equal(snap.items.length,3);assert.equal(snap.carrier,'yandex_go');
 assert.deepEqual(snap.items.map(i=>i.quantity).sort(),[1,2,3]);
 await dialog.getByRole('link',{name:'Открыть мой заказ',exact:true}).tap();
 await expect(customer.getByRole('heading',{name:'Выбор покупателя с витрины'})).toBeVisible();
 await outsider.goto(app+'/account/requests/'+order);await expect(outsider.getByText('Волгоград, улица Мира, дом 10, квартира 5',{exact:false})).toHaveCount(0);
 await maker.goto(app+'/seller/cabinet?tab=orders&order='+order);
 const summary=maker.getByRole('heading',{name:'Выбор покупателя с витрины'}).locator('..');
 for(const title of names)await expect(summary.locator(':scope > ul').getByText(title,{exact:false})).toBeVisible();
 await maker.getByRole('button',{name:'Записать предложение',exact:true}).tap();
 const offer=maker.getByRole('dialog',{name:'Записать предложение',exact:true});await expect(offer.getByLabel('Цена, ₽',{exact:true})).toHaveValue('3620');
 await offer.getByRole('button',{name:'Записать предложение',exact:true}).tap();await expect(offer).toBeHidden();
 await maker.getByRole('button',{name:'Подтвердить заказ',exact:true}).tap();const confirm=maker.getByRole('dialog',{name:'Подтвердить заказ',exact:true});await confirm.getByRole('checkbox').check();await confirm.getByRole('button',{name:'Подтвердить заказ',exact:true}).tap();await expect(confirm).toBeHidden();
 assert.equal(await scalar(`private.booking_status(${quote(shop)},${quote(day)})`),'full');
 await shot('shop-cart-confirmed',maker);
 for(const button of ['Начать работу','Готов к выдаче','Отметить выдачу']){await maker.getByRole('button',{name:button,exact:true}).tap();await expect(maker.locator('form fieldset[disabled]')).toHaveCount(0);}
 await customer.reload();await expect(customer.getByRole('heading',{name:'Как вам десерт?'})).toBeVisible();
 await customer.getByLabel('Отзыв',{exact:true}).fill('Все изделия вкусные, проверка корзины '+width);
 await customer.getByLabel('Фото или видео',{exact:true}).setInputFiles({name:'review.jpg',mimeType:'image/jpeg',buffer:image});await customer.getByRole('button',{name:'Добавить вложение',exact:true}).tap();await expect(customer.getByText('Вложение добавлено.',{exact:false})).toBeVisible();
 await customer.getByRole('button',{name:'Опубликовать отзыв',exact:true}).tap();await expect(customer.getByText('Ваш отзыв опубликован в витрине кондитера.')).toBeVisible();
 assert.equal(await scalar(`(select product_id from public.shop_reviews where inquiry_id=${quote(order)})`),null);
 await shot('shop-cart-completed-review',customer);
 // A second order proves cancellation releases the shared calendar slot.
 const cancelDay=await scalar('current_date+54');await rpc('set_day_limit',{p_day:cancelDay,p_slots:1});
 await customer.goto(app+'/catalog/manual-anna');await customer.getByRole('button',{name:names[0],exact:true}).tap();await dialog.getByRole('button',{name:'В корзину',exact:true}).tap();
 await customer.getByRole('button',{name:/^Корзина \(1\)/}).tap();await expect(dialog.getByRole('button',{name:'Выбрать дату',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'Выбрать дату',exact:true}).tap();
 await dialog.getByLabel('Дата получения').fill(cancelDay);await expect(dialog.getByRole('button',{name:'Далее — получение',exact:true})).toBeEnabled();await dialog.getByRole('button',{name:'Далее — получение',exact:true}).tap();await dialog.getByRole('button',{name:'Проверить заказ',exact:true}).tap();await dialog.getByRole('checkbox').check();await dialog.getByRole('button',{name:'Отправить кондитеру',exact:true}).tap();await expect(dialog.getByRole('link',{name:'Открыть мой заказ',exact:true})).toBeVisible();
 const cancelOrder=await scalar(`(select inquiry_id from public.storefront_orders where seller_id=${quote(shop)} and inquiry_id<>${quote(order)})`);
 assert.equal(await scalar(`(select product_id from public.storefront_orders where inquiry_id=${quote(cancelOrder)})`),items[0]);
 await maker.goto(app+'/seller/cabinet?tab=orders&order='+cancelOrder);await maker.getByRole('button',{name:'Записать предложение',exact:true}).tap();await maker.getByRole('dialog',{name:'Записать предложение',exact:true}).getByRole('button',{name:'Записать предложение',exact:true}).tap();await expect(maker.getByRole('dialog')).toBeHidden();await maker.getByRole('button',{name:'Подтвердить заказ',exact:true}).tap();await maker.getByRole('dialog').getByRole('checkbox').check();await maker.getByRole('dialog').getByRole('button',{name:'Подтвердить заказ',exact:true}).tap();await expect(maker.getByRole('dialog')).toBeHidden();
 assert.equal(await scalar(`private.booking_status(${quote(shop)},${quote(cancelDay)})`),'full');
 await maker.getByRole('button',{name:'Отменить заказ',exact:true}).tap();const cancellation=maker.getByRole('dialog',{name:'Отменить заказ',exact:true});await cancellation.getByLabel('Причина',{exact:true}).fill('Покупатель отменил весь составной заказ');await cancellation.getByRole('button',{name:'Отменить заказ',exact:true}).tap();await expect(cancellation).toBeHidden();
 assert.equal(await scalar(`private.booking_status(${quote(shop)},${quote(cancelDay)})`),'open');await shot('shop-cart-cancelled',maker);
 const guest=await buyerContext.browser().newContext({viewport:{width,height:812},isMobile:true,hasTouch:true});const guestPage=await guest.newPage();
 await guestPage.goto(app+'/catalog/manual-anna');await expect(guestPage.getByText('Все изделия вкусные, проверка корзины '+width,{exact:true})).toBeVisible();
 await guestPage.getByRole('button',{name:names[0],exact:true}).tap();await guestPage.getByRole('dialog').getByLabel('Количество упаковок',{exact:true}).fill('2');await guestPage.getByRole('button',{name:'В корзину',exact:true}).tap();
 await guestPage.reload();await guestPage.getByRole('button',{name:/^Корзина \(1\)/}).tap();await expect(guestPage.getByRole('dialog').getByLabel('Количество: '+names[0],{exact:true})).toHaveValue('2');
 await guest.addCookies(await otherContext.cookies(app));await guestPage.reload();await expect(guestPage.getByRole('button',{name:/^Корзина \(1\)/})).toBeVisible();
 await guest.addCookies(await buyerContext.cookies(app));await guestPage.reload();await expect(guestPage.getByRole('button',{name:/^Корзина /})).toHaveCount(0);
 await guest.close();
 assert.deepEqual(errors,[]);
 console.log('Cart '+width+': 3 products, quantities, quote, weekday, pickup/Yandex, stale price, retry, snapshot, capacity, handover, review and draft isolation passed');
 } catch(error) {
  console.error('Cart browser errors',errors);
  if(process.env.LAKOMIO_QA_OUTPUT) await customer.screenshot({path:process.env.LAKOMIO_QA_OUTPUT+'/cart-failure.png',fullPage:true}).catch(()=>{});
  throw error;
 } finally {await Promise.all([maker,customer,outsider].map(p=>p.close()));}
}
