# Builds a fictional Telegram JSON export (made-up people, generated pictures)
# to try the viewer and to take the README screenshots.
#
#   pwsh tools\make-demo.ps1
#   TelegramExportViewer.cmd -Root demo\DataExport
param([string]$Out = (Join-Path (Split-Path $PSScriptRoot -Parent) 'demo'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$exp = Join-Path $Out 'DataExport\DataExport_2026-11-20-json'
Remove-Item -Recurse -Force (Join-Path $Out 'DataExport') -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$exp\chats\chat_01\photos", "$exp\chats\chat_02\photos", "$exp\profile_pictures" | Out-Null

# ---------- generated pictures
function New-Scene([string]$path, [string]$kind, [int]$w = 1280, [int]$h = 960) {
    $bmp = New-Object System.Drawing.Bitmap $w, $h
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
    $c = @{
        lake     = @('#7ec8f2', '#d9f0fb', '#3d8f5a', '#2f6fa3')
        mountain = @('#ff9a62', '#ffd59e', '#5b4a7a', '#2e2a4f')
        city     = @('#1d2b53', '#7e5fa8', '#ffb347', '#111827')
        profile  = @('#6dd5ed', '#2193b0', '#ffffff', '#ffffff')
    }[$kind]
    $sky = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.ColorTranslator]::FromHtml($c[0])), ([System.Drawing.ColorTranslator]::FromHtml($c[1])), 90
    $g.FillRectangle($sky, $rect)
    $b = { param($hex) New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex)) }
    switch ($kind) {
        'lake' {
            $g.FillEllipse((& $b '#fff6b0'), [int]($w * 0.72), [int]($h * 0.12), 140, 140)
            $g.FillPolygon((& $b '#4f9d6b'), [System.Drawing.Point[]]@((New-Object System.Drawing.Point 0, ([int]($h * .55))), (New-Object System.Drawing.Point ([int]($w * .3)), ([int]($h * .35))), (New-Object System.Drawing.Point ([int]($w * .6)), ([int]($h * .55)))))
            $g.FillPolygon((& $b $c[2]), [System.Drawing.Point[]]@((New-Object System.Drawing.Point ([int]($w * .35)), ([int]($h * .58))), (New-Object System.Drawing.Point ([int]($w * .7)), ([int]($h * .3))), (New-Object System.Drawing.Point $w, ([int]($h * .58)))))
            $g.FillRectangle((& $b $c[3]), 0, [int]($h * .56), $w, $h)
            for ($i = 0; $i -lt 14; $i++) { $g.FillRectangle((& $b '#5aa3d6'), (60 + $i * 90), [int]($h * (.62 + ($i % 4) * .08)), 50, 6) }
        }
        'mountain' {
            $g.FillEllipse((& $b '#fff1c1'), [int]($w * .45), [int]($h * .3), 180, 180)
            $g.FillPolygon((& $b '#8a6fa8'), [System.Drawing.Point[]]@((New-Object System.Drawing.Point 0, $h), (New-Object System.Drawing.Point ([int]($w * .25)), ([int]($h * .35))), (New-Object System.Drawing.Point ([int]($w * .55)), $h)))
            $g.FillPolygon((& $b $c[2]), [System.Drawing.Point[]]@((New-Object System.Drawing.Point ([int]($w * .3)), $h), (New-Object System.Drawing.Point ([int]($w * .65)), ([int]($h * .25))), (New-Object System.Drawing.Point $w, $h)))
            $g.FillPolygon((& $b '#ffffff'), [System.Drawing.Point[]]@((New-Object System.Drawing.Point ([int]($w * .6)), ([int]($h * .32))), (New-Object System.Drawing.Point ([int]($w * .65)), ([int]($h * .25))), (New-Object System.Drawing.Point ([int]($w * .7)), ([int]($h * .32)))))
            $g.FillRectangle((& $b $c[3]), 0, [int]($h * .85), $w, $h)
        }
        'city' {
            $rnd = New-Object System.Random 7
            for ($x = 0; $x -lt $w; $x += 90) {
                $bh = $rnd.Next([int]($h * .25), [int]($h * .7))
                $g.FillRectangle((& $b $c[3]), $x, $h - $bh, 80, $bh)
                for ($y = $h - $bh + 20; $y -lt $h - 20; $y += 40) { for ($k = 0; $k -lt 3; $k++) { if ($rnd.Next(3) -gt 0) { $g.FillRectangle((& $b $c[2]), $x + 10 + $k * 24, $y, 12, 18) } } }
            }
        }
        'profile' {
            $g.FillEllipse((& $b '#ffffff'), [int]($w * .32), [int]($h * .2), [int]($w * .36), [int]($w * .36))
            $g.FillEllipse((& $b '#ffffff'), [int]($w * .15), [int]($h * .62), [int]($w * .7), [int]($h * .7))
        }
    }
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
    $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
    $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 88L
    $bmp.Save($path, $codec, $ep)
    $g.Dispose(); $bmp.Dispose()
}
New-Scene "$exp\chats\chat_01\photos\photo_1.jpg" 'lake'
New-Scene "$exp\chats\chat_02\photos\photo_1.jpg" 'mountain' 1280 860
New-Scene "$exp\chats\chat_02\photos\photo_2.jpg" 'city' 960 1200
New-Scene "$exp\profile_pictures\photo_1.jpg" 'profile' 640 640

# ---------- messages
$me = @{ id = 'user1000001'; name = 'Alex Morgan' }
$P = @{
    emma   = @{ id = 'user2000002'; name = 'Emma Wilson' }
    lucas  = @{ id = 'user2000003'; name = 'Lucas Martin' }
    sophie = @{ id = 'user2000004'; name = 'Sophie Laurent' }
    daniel = @{ id = 'user2000005'; name = 'Daniel Kim' }
    olivia = @{ id = 'user2000006'; name = 'Olivia Brown' }
}
$now = Get-Date
function T([double]$daysAgo, [string]$hm) { $d = $now.Date.AddDays(-$daysAgo); $p = $hm.Split(':'); $d.AddHours([int]$p[0]).AddMinutes([int]$p[1]) }
$script:mid = 100
function Msg($who, $when, $text, [hashtable]$extra = @{}) {
    $script:mid++
    $m = [ordered]@{ id = $script:mid; type = 'message'; date = $when.ToString('yyyy-MM-ddTHH:mm:ss'); date_unixtime = [string]([DateTimeOffset]$when).ToUnixTimeSeconds(); from = $who.name; from_id = $who.id }
    foreach ($k in $extra.Keys) { $m[$k] = $extra[$k] }
    $m.text = $text
    $m.text_entities = @(if ($text) { [ordered]@{ type = 'plain'; text = $text } })
    if ($extra.ContainsKey('entities')) { $m.text_entities = $extra.entities; $m.Remove('entities'); $m.text = ($extra.entities | ForEach-Object { $_.text }) -join '' }
    $m
}
function Svc($who, $when, $action, [hashtable]$extra = @{}) {
    $script:mid++
    $m = [ordered]@{ id = $script:mid; type = 'service'; date = $when.ToString('yyyy-MM-ddTHH:mm:ss'); date_unixtime = [string]([DateTimeOffset]$when).ToUnixTimeSeconds(); actor = $who.name; actor_id = $who.id; action = $action }
    foreach ($k in $extra.Keys) { $m[$k] = $extra[$k] }
    $m.text = ''; $m.text_entities = @(); $m
}
function New-Reactions($emoji, $who) { , @([ordered]@{ type = 'emoji'; count = $who.Count; emoji = $emoji; recent = @($who | ForEach-Object { [ordered]@{ from = $_.name; from_id = $_.id; date = $now.ToString('s') } }) }) }

# Emma - private chat with mixed content
$e = $P.emma
$script:mid = 5000
$emma = @(
    (Msg $e (T 2 '18:02') 'Are we still on for the lake this weekend? 🏞')
    (Msg $me (T 2 '18:05') 'Absolutely! I already checked the weather: sunny on Saturday ☀️')
    (Msg $e (T 2 '18:06') 'Perfect. Should I bring the kayak?')
    (Msg $me (T 2 '18:10') 'Yes please, and I''ll take care of the picnic 🧺' @{ edited = (T 2 '18:11').ToString('s'); edited_unixtime = '0' })
    (Msg $e (T 1 '09:14') '' @{ media_type = 'voice_message'; file = 'chats/chat_01/voice_messages/audio_1.ogg'; mime_type = 'audio/ogg'; duration_seconds = 17 })
    (Msg $me (T 1 '09:20') 'Ha, got it 😄 See you there at 10')
    (Msg $e (T 1 '09:21') '' @{ location_information = [ordered]@{ latitude = 46.2044; longitude = 6.1432 }; place_name = 'North Beach Parking' ; address = 'Lakeside Road 12' })
    (Msg $e (T 0 '10:42') 'The view this morning was unreal' @{ photo = 'chats/chat_01/photos/photo_1.jpg'; photo_file_size = 120000; width = 1280; height = 960; reactions = (New-Reactions '❤️' @($me)) })
)
$replyTarget = $emma[6].id
$emma += @(
    (Msg $me (T 0 '10:45') 'Wow, what a place! Found it easily thanks to the pin 📍' @{ reply_to_message_id = $replyTarget; reactions = (New-Reactions '👍' @($e)) })
    (Msg $me (T 0 '10:46') '😂')
    (Msg $e (T 0 '10:48') 'Next time we bring the tent ⛺' @{ entities = @([ordered]@{ type = 'plain'; text = 'Next time we bring the tent ⛺ Check this one: ' }, [ordered]@{ type = 'link'; text = 'https://example.com/tents' }) })
    (Msg $me (T 0 '10:52') 'Deal! Send me the photos from today when you can 🙏')
)

# Hiking club - group
$script:mid = 7000
$hk = @(
    (Svc $me (T 30 '19:00') 'create_group' @{ title = 'Hiking Club 🏔'; members = @('Alex Morgan', 'Sophie Laurent') })
    (Svc $me (T 30 '19:01') 'invite_members' @{ members = @('Daniel Kim', 'Olivia Brown', 'Lucas Martin') })
    (Msg $P.sophie (T 1 '20:01') 'Hi everyone! Where do we go next Sunday?')
    (Msg $P.daniel (T 1 '20:03') 'I vote for the ridge trail, the foliage should be amazing right now 🍂')
    (Msg $P.olivia (T 1 '20:04') 'Let''s vote!')
    (Msg $P.olivia (T 1 '20:04') '' @{ poll = [ordered]@{ question = 'Next hike?'; closed = $false; total_voters = 5; answers = @([ordered]@{ text = 'Ridge trail'; voters = 3; chosen = $true }, [ordered]@{ text = 'Waterfall loop'; voters = 1; chosen = $false }, [ordered]@{ text = 'Old mill path'; voters = 1; chosen = $false }) } })
    (Msg $P.daniel (T 0 '08:15') 'Sunset from last time, for motivation 😍' @{ photo = 'chats/chat_02/photos/photo_1.jpg'; photo_file_size = 130000; width = 1280; height = 860; reactions = (New-Reactions '🔥' @($me, $P.sophie, $P.olivia)) })
    (Msg $P.sophie (T 0 '08:20') 'Ridge trail it is then! Meeting point at 7:30?')
)
$hk += @(
    (Msg $me (T 0 '08:24') 'Works for me 👍 I can drive, 3 seats free' @{ reply_to_message_id = $hk[7].id })
    (Msg $P.lucas (T 0 '08:31') 'Count me in! 🙋‍♂️')
    (Msg $P.olivia (T 0 '08:33') 'Me too, I''ll bring snacks 🍫' @{ reactions = (New-Reactions '❤️' @($P.daniel, $me)) })
)

function Simple($name, $who, $lines) {
    $script:mid += 100
    $msgs = foreach ($l in $lines) { Msg ($(if ($l[0] -eq 'me') { $me } else { $who })) (T $l[1] $l[2]) $l[3] }
    [ordered]@{ name = $name; type = 'personal_chat'; id = [long]($who.id -replace '\D'); messages = @($msgs) }
}

$lucasChat = [ordered]@{ name = 'Lucas Martin'; type = 'personal_chat'; id = 2000003; messages = @(
        (Msg $P.lucas (T 3 '17:40') 'Here is the trail map for Sunday' @{ file = 'chats/chat_03/files/trail-map.pdf'; file_name = 'trail-map.pdf'; file_size = 1843200; mime_type = 'application/pdf' })
        (Svc $me (T 3 '17:55') 'phone_call' @{ duration_seconds = 312; discard_reason = 'hangup' })
        (Msg $P.lucas (T 1 '13:05') 'Thanks for the call! See you Sunday')
    )
}

$chats = @(
    [ordered]@{ name = 'Emma Wilson'; type = 'personal_chat'; id = 2000002; messages = @($emma) }
    [ordered]@{ name = 'Hiking Club 🏔'; type = 'private_supergroup'; id = 3000001; messages = @($hk) }
    $lucasChat
    (Simple 'Sophie Laurent' $P.sophie @(@('o', 1, '21:10', 'Did you finish the book?'), @('me', 1, '21:30', 'Almost! Two chapters left 📖')))
    [ordered]@{ name = $null; type = 'saved_messages'; id = 1000001; messages = @((Msg $me (T 2 '08:00') 'Gear checklist: boots, water, headlamp, rain jacket')) }
    (Simple 'Daniel Kim' $P.daniel @(@('o', 4, '12:00', 'Lunch tomorrow?'), @('me', 4, '12:20', 'Sure, the usual place at 1pm')))
    (Simple 'Olivia Brown' $P.olivia @(@('me', 5, '19:00', 'Happy birthday! 🎂🎉'), @('o', 5, '19:30', 'Thank you so much! ❤️')))
    [ordered]@{ name = 'Design Team'; type = 'private_group'; id = 3000002; messages = @((Msg $P.sophie (T 6 '10:00') 'New mockups are in the shared folder'), (Msg $me (T 6 '10:15') 'Great work, I''ll review them today')) }
    (Simple 'Noah Garcia' @{ id = 'user2000007'; name = 'Noah Garcia' } @(@('o', 9, '16:00', 'Is the bike still for sale?'), @('me', 9, '16:45', 'Yes, come and see it on Saturday')))
    (Simple 'Mia Rossi' @{ id = 'user2000008'; name = 'Mia Rossi' } @(, @('o', 12, '09:00', 'Thanks for the recipe, it was delicious!')))
    (Simple 'Ethan Clarke' @{ id = 'user2000009'; name = 'Ethan Clarke' } @(, @('me', 15, '18:00', 'Concert tickets booked 🎸')))
)

$data = [ordered]@{
    about                = 'Demo export with fictional data.'
    personal_information = [ordered]@{ user_id = 1000001; first_name = 'Alex'; last_name = 'Morgan'; phone_number = '+1 555 0100'; username = '@alex_demo'; bio = 'Weekend hiker and amateur photographer.' }
    profile_pictures     = @([ordered]@{ date = (T 100 '10:00').ToString('s'); date_unixtime = '1700000000'; photo = 'profile_pictures/photo_1.jpg' })
    contacts             = [ordered]@{ about = ''; list = @($P.Values | ForEach-Object { $n = $_.name.Split(' '); [ordered]@{ user_id = [long]($_.id -replace '\D'); first_name = $n[0]; last_name = $n[1]; phone_number = '+1 555 01' + ($_.id.Substring($_.id.Length - 2)); date = (T 200 '10:00').ToString('s') } }) }
    chats                = [ordered]@{ about = ''; list = $chats }
}
$data | ConvertTo-Json -Depth 20 | Set-Content -Encoding utf8 "$exp\result.json"
"OK $exp"
