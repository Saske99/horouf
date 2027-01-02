# حروف v1.6.2

## النشر
نفس السابق: ارفع المجلد كله على Netlify (ومتغير GEMINI_API_KEY).

## خطوة لازمة بـ Firebase حتى يشتغل تعديل بنك الإجابات وأزرار الذكاء الاصطناعي
Realtime Database ← Rules ← ضيف هذا المقطع جوه "rules" يم "rooms" و "admins" (لا تمسح الموجود):

    "settings": {
      ".read": "auth != null",
      ".write": "auth != null && root.child('admins').child(auth.uid).val() === true"
    },
    "bank": {
      ".read": "auth != null",
      ".write": "auth != null && root.child('admins').child(auth.uid).val() === true"
    }

## ملفات الإجابات
data/l01 .. l28 = الحروف بالترتيب من ا إلى ي. داخل كل مجلد: person, animal, plant, object, place, wildcard.
تعديلات المطور تنحفظ بـ Firebase تحت bank/ وتغلب على الملف الأصلي.
