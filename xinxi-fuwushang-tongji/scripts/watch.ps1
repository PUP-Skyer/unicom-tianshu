Set-Location $PSScriptRoot

$env:CREATE_DEFAULT_WATCHES='false'
$env:DISABLE_VERSION_CHECK='true'
$opts=@('-h','127.0.0.1','-d','./watchdata','-C','-b','-r','all','1')
if (!(Test-Path ./watchdata/changedetection.json)) { $opts+=@('-u','https://www.ha.10086.cn/shop/bandReserve/disIndex','-u','https://simprice.cn/broadband/city/zhengzhou.html') }
& changedetection.io.exe @opts


