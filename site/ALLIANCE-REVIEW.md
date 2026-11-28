# AW — THE ALLIANCE
## ميثاق التعاون المعتمد — 23 نوفمبر 2026
1. يحتفظ كل نادٍ باسمه وهويته واستقلال قراره. يتعامل ممثلو الطرفين باحترام، ويشاركون في الأنشطة طوعًا.
2. يجوز للنادي طلب دعم AW، كما يجوز له المشاركة بخبرته في مبادرة تقترحها AW. يحدّد الطرفان ما يستطيع كل منهما تقديمه لكل نشاط.
3. قبل الإعلان، يعتمد ممثل عن كل طرف وصف النشاط وأهدافه وتاريخه ومكانه ومسؤوليات التنظيم والمتطوعين والموارد وأي مصاريف. يتطلب أي تعديل جوهري موافقتهما.
4. يتفق المشاركون مسبقًا على نص الإعلان والقنوات والصور ونسبة العمل لأصحابه. يلزم إذن صريح لكل استعمال لاسم النادي أو شعاره، وموافقة أصحاب الصور عند الاقتضاء.
5. تُستخدم بيانات الممثل لمراجعة الطلب والتواصل والتنسيق. يقتصر الوصول عليها على المراجعين المخولين. يتطلب نشر الملف العام موافقة مستقلة على محتواه. يراجع الفريق طلبات التصحيح والسحب عبر جهة التواصل المتفق عليها.
6. يستطيع أي طرف إنهاء المشاركة بإشعار الممثل الآخر. يتفق الطرفان على تسوية الالتزامات القائمة، وإبلاغ المشاركين، وتحديث المواد المنشورة وسحب الأذونات حسب الاتفاق.

## Approved collaboration charter — 23 November 2026
Each organization retains its identity and decision-making authority. Participation is voluntary. Partners treat one another with respect. Either party may propose an activity and choose which responsibilities to accept. Before announcing a project, both representatives approve its purpose, venue, dates, tasks, resources and expenses in writing. Material changes require renewed agreement. Both parties approve media, credits and channels. Obtain permission for each use of a club name or logo and for identifiable photographs. Only authorized reviewers handle private representative information. Public profiles require separate approval. Representatives may request correction or withdrawal through the agreed contact. Either party may end participation by notifying the other and arranging outstanding commitments and communications.

## الخصوصية وإدارة الطلبات
للتواصل مع SOL-001 عبر الهاتف أو واتساب استخدم 0780 58 53 53. تُحذف البيانات الخاصة للطلب في عملية التنظيف اليومية بعد 120 يومًا من إغلاقه بالقبول أو الرفض. يبقى الملف العام المصرّح بنشره قابلًا للسحب.

## Private administration
From the site directory, use Node 24 with the credential for the intended database supplied privately (for production, set VERCEL_ENV=production and TURSO_DATABASE_URL), or AW_DB pointing to a local SQLite test file. Run node manage-alliance.mjs list, then node manage-alliance.mjs show REF. A private terminal is required because show includes representative contact details.

Use node manage-alliance.mjs status REF "UNDER REVIEW", followed by MEETING then APPROVED or REJECTED. After confirming publication permission, run node manage-alliance.mjs profile REF profile.json. Use name, organization, wilaya, category, description, image (HTTPS URL), website (HTTPS), projects (documented project text) and permissionConfirmed (true). Only public fields are accepted. Approval alone does not publish the request.

Use node manage-alliance.mjs operation ID activity.json with name, description, image, clubs (array of public profile references), date, location and status. The same ID updates the activity. Use withdraw REF to remove a profile and hide dependent activities, or remove-operation ID to remove an activity.
