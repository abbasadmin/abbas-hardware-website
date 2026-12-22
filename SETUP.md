# Abbas Hardware website — setup guide

This package is the website source, not a live deployed admin system yet.

## 1. Create the cloud database
1. Create a free project at https://supabase.com/.
2. In Project Settings → API, copy the Project URL and the `anon` / publishable key.
3. Open SQL Editor in Supabase and run the contents of `supabase-setup.sql`.
4. In Authentication → Providers / Sign-in settings, keep Email enabled and disable public sign-ups.
5. In Authentication → Users, create the one admin user:
   - Email: `abbasadmin@abbas-hardware.local`
   - Password: choose a strong private password yourself.
   - If Supabase requires email confirmation, turn off email confirmations for this private admin-only project, or use a real email address and update the login mapping in `admin.js`.
   - Never share the password in chat or put it in source files.

## 2. Configure the website
Edit `config.js` and replace the two PASTE_ values with your Supabase Project URL and anon/publishable key. Keep `ADMIN_USERNAME` as `abbasadmin`.
The login form accepts the username `abbasadmin`; Supabase Auth checks the corresponding internal email alias above.

## 3. Upload to GitHub
In the GitHub repository `abbasadmin/abbas-hardware-website`, choose Add file → Upload files, extract this ZIP on your computer first, then drag the files and folders inside the extracted folder (not the outer folder) into the upload area. Commit changes.

## 4. Connect Vercel
In Vercel, open the existing project → Settings → Git → Connect Git Repository → choose `abbasadmin/abbas-hardware-website`. If Vercel asks for framework settings, choose Other; the site is plain HTML/CSS/JS. Deploy.

## Security note
The SQL policies allow any authenticated account to manage products. This project must remain admin-only: disable public sign-ups and create only the trusted admin account. Do not expose a Supabase service-role key in browser files. For stricter multi-admin access, add an admin-role table and role-checking RLS policies before inviting other users.
