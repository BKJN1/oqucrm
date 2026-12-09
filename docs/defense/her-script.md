# Сценарий для со-докладчицы: что говорить и на какие вопросы отвечать

Экзамен на английском, поэтому реплики даны на английском, под каждой короткий смысл по-русски. Говорить своими словами можно и нужно: это каркас, а не текст для чтения. Числа функций, таблиц и проверок не называй (их называет напарник), чтобы не расходиться со слайдами.

Говорить честно: «I prepared the problem, market and user part» и «I run the manager's part of the demo». Про код и базу данных говорит напарник.

---

## Слайд 2. The problem (≈1 мин)

> Education centers in Kazakhstan get most requests in Telegram, WhatsApp and Instagram. The answer often depends on whose phone received the message. Client history lives in Excel, so nobody sees what was promised or who replied last. Managers answer late and forget trial lessons, so leads quietly drop out. And the head of the center cannot quickly say how many trials we had last month.

По-русски: четыре боли — сообщения теряются, история в Excel, поздние ответы и забытые пробные, нет живых цифр. Если спросят «откуда данные?»: «это гипотеза по тому, как работают небольшие центры; для проверки нужен пилот в одном центре, замерить потерянные заявки и время ответа».

## Слайд 3. Aim and objectives (≈1 мин)

> Our aim is one CRM where every Telegram message becomes a tracked lead, with AI help for managers. We set four objectives. Communication: a Telegram message appears in the CRM and the manager replies from it. AI assistance: the AI drafts a reply in the client's language with real prices and free seats, and the manager reviews it. Analytics: a dashboard and plain-language questions give numbers on leads, conversion and revenue. And security with languages: roles are enforced inside the database, and the interface works in English, Russian and Kazakh. Behind this there are more than a hundred functions that create and change data.

По-русски: цель и четыре задачи: общение, AI, аналитика, безопасность и языки. Число функций не называйте точно: «more than a hundred», его называет напарник.

## Слайд 4. Competitors (≈1,5 мин)

> We compared four products: Bitrix24, Kommo, Umai CRM and ours. Bitrix24 is a big universal platform and needs an integrator. Kommo sells through messengers but has no education logic like groups and attendance. Umai CRM is our closest competitor: it is built for education centers and already has WhatsApp, Instagram, a mobile app and real customers, and its iOS app also declares Kazakh. So we do not claim to be better everywhere. Our difference is how the AI works: it drafts a reply in the client's language with real prices and free seats, and the manager decides. The invoice in the chat adds lessons to the group after the payment is confirmed.

По-русски: Umai сильнее по каналам и клиентам, мы не говорим «мы лучше во всём», наше отличие — AI помогает менеджеру, а не заменяет его. Цены Umai: 20 000 ₸ базовый, 50 000 ₸ с тремя каналами, 120 000 ₸ с AI-ботом в месяц (источник: umaicrm.kz, проверено 2 декабря).

## Слайд 5. SWOT (≈1 мин)

> Strengths: we cover the whole school workflow, courses, groups, attendance and payments, and the AI works with human confirmation. Weaknesses: it is a new product with no customers yet, only Telegram works as a live channel, and there is no staff mobile app. Opportunities, as hypotheses: many small centers have no CRM and parents already use Telegram. Threats: bigger competitors, dependence on Telegram, Claude and Supabase, and the law on storing personal data in Kazakhstan.

## Слайд 6. Use cases (≈1 мин)

> There are seven actors: four human roles (the client, the manager, the head of sales and the admin), a new staff user who can sign up, and two systems, Telegram and the AI service. The client only writes to the bot, they never log in. The diagram shows all forty use cases, each in the column of the lowest role that may do it. The manager replies, creates a deal from the chat, moves it along the pipeline, searches, issues the invoice and confirms the payment, and sees the dashboard with their own numbers. The head sees the whole center, can reassign, marks attendance, manages groups and deletes records. The admin manages users and roles and sets when the AI may answer by itself. The blue ovals are the AI features, and the AI draft is optional: it extends the reply.

Передача слова напарнику: «Now my colleague will show how it is built.»

Слайда про ограничения в колоде больше нет. Говорите о них только если спросят (ваш вопрос 6 ниже).

---

## Демо: ты менеджер (≈3 мин, выучить руками)

Входишь как `aliya@oqu.kz`, пароль `demo1234` (на сайте демо-аккаунт менеджера). Порядок:
1. Открыть дашборд: «The manager sees only her own numbers.»
2. С телефона написать боту сообщение про курс. В «Входящих» оно появляется само, без перезагрузки.
3. Нажать «AI-ответ»: появляется черновик на языке клиента с настоящей ценой. Прочитать, поправить, нажать «Отправить».
4. Создать сделку из чата (AI уже вытащил курс, возраст, день).
5. Выставить счёт в чате, нажать «Paid»: сделка закрыта, клиент записан в группу, занятия начислены.
6. Поиск `суббота` / `сенбі` (Ctrl+K).

Передача напарнику: «Now my colleague will show the head's view and the admin panel.»

План Б, если нет интернета: кнопка «Имитировать входящее» вместо телефона, остальное то же.

---

## Твои вопросы (EN-ответ, затем смысл)

**1. What is a CRM and how is it different from an ERP?**
CRM manages clients and the sales funnel: leads, deals, tasks, communication. ERP manages internal resources like accounting, warehouse and payroll. Ours is a CRM because it follows a client from the first Telegram message to payment.
*Смысл: CRM про клиентов и продажи, ERP про внутренние ресурсы (бухгалтерия, склад, зарплата).*

**2. How are you different from Umai CRM and Bitrix24?**
Bitrix24 is a general platform and needs an integrator; Umai is made for education centers and is ahead of us on channels and customers, so we do not claim AI is unique. Our difference is that the AI drafts and a person decides, with real prices and free seats, and the invoice flow adds lessons after confirmation.
*Смысл: не говорить «мы лучше». Сильные стороны Umai признать.*

**3. Who uses the system and what can each role do?**
Three staff roles. A manager sees only their own clients, deals and payments. A head sees the whole center and can reassign and delete. An admin can also manage users, roles and AI settings. The client is not a user; they only write in Telegram.

**4. What does the dashboard show, and how is conversion calculated?**
New leads, deals, conversion, revenue and a funnel. Conversion is the share of deals created in the period that are now in a won stage, for example 8 won out of 28 deals is 28.6%. Revenue is the sum of payments in the period. A manager sees numbers only for their own clients.

**5. Can you use real clients' chats with this setup?**
Not for a real launch as it is. The demo database is in Frankfurt, and chat text goes to an AI provider outside Kazakhstan. The law on personal data requires storing citizens' data in Kazakhstan (we cite article 12, we plan to re-check the exact wording). A real launch needs a server in Kazakhstan and client consent; in the demo we use synthetic data.

**6. What is your limitation or biggest risk?**
Telegram is the only live channel, payments are confirmed by hand, and the product has no real customers yet. The AI auto-reply can send a wrong promise, so it is off by default and the manager reviews everything in working hours.

## Если спросили техническое (не твоё)

Не пытайся объяснять, скажи: «That is my colleague's part, but in short: the database itself checks the rights, even if a button is hidden. [Имя] will explain.» Для архитектуры можно одной фразой: «Think of a café: the browser is the guest, the app is the waiter, the database is the kitchen, and the kitchen checks who may take what.»

---

## План репетиции
1. Прочитать PDF-памятку [guide/OquCRM-guide.pdf](guide/OquCRM-guide.pdf), потом пересказать каждый слайд своими словами, не глядя.
2. Три полных прогона с таймером и передачей слова: 1→2, 6→7, демо→напарник.
3. Демо-часть руками на живом сайте минимум 3 раза, включая план Б.
4. Напарник задаёт тебе вопросы выше вперемешку с техническими, ты отвечаешь вслух. Потом меняетесь.
