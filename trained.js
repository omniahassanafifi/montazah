/* ============================================================
   مكان الموديل المدرَّب — the trained-model slot
   ------------------------------------------------------------
   الملف ده فاضي دلوقتي، فالتطبيق بيشتغل بالقواعد المكتوبة (v0).

   بعد الزيارة الميدانية وتسمية الحالات، تتدرب شجرة قرار صغيرة،
   وتتحول لشجرة بصيغة JSON، وتُحط هنا بدل null بالشكل ده:

   export const TRAINED = {
     version: "1",
     trainedAt: "2027-03-01",
     nCases: 120,            // عدد الحالات اللي اتدرب عليها
     accuracy: 0.83,         // الدقة على حالات لم تُستخدم في التدريب (اختياري)
     source: "زيارة ميدانية — 120 حالة معلَّمة",
     tree: {
       f: "age", op: "==", v: "senior",
       then: { leaf: "fatigue" },
       else: {
         f: "speed", op: "==", v: "بطيئة",
         then: { leaf: "fatigue" },
         else: { leaf: "none" }
       }
     }
   };

   قواعد الشجرة:
   - عقدة قرار: { f, op, v, then, else }
     f: اسم المدخل من قائمة FEATURES في model.js
     op: ==  !=  <  <=  >  >=  in
   - ورقة: { leaf: "..." }
     والقيمة فيها أسماء الاحتياجات مفصولة بـ + مثل "vision+fatigue"،
     أو "none" لو الزائر مش محتاج حاجة إضافية.
   - المدخلات المتاحة: age, bg, duration, speed, stops, backtracks, dwell,
     feedback, decl_mobility, decl_vision, decl_hearing, decl_sensory,
     decl_cognitive, decl_fatigue, pref_shade, pref_quiet, pref_wc, pref_companion

   مهم: لو الملف ده فاضي أو فيه خطأ، التطبيق يرجع للقواعد لوحده.
   ============================================================ */

export const TRAINED = null;
