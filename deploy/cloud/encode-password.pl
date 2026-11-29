# Percent-encodes the password inside DATABASE_URL and DIRECT_URL so symbols cannot break the address. Never prints it.
use strict; use warnings;
my $file = shift || '.env.cloud';
open my $in, '<:raw', $file or die "cannot read $file"; my @lines = <$in>; close $in;
my $done = 0;
for (@lines) {
  next unless m{^(DATABASE_URL|DIRECT_URL)=(postgresql://[^:]+:)(.*)(\@[^\@]+?)(\r?\n)?$};
  my ($key, $head, $pw, $tail, $eol) = ($1, $2, $3, $4, $5 // '');
  next if $pw =~ /^(?:[A-Za-z0-9._~-]|%[0-9A-Fa-f]{2})*$/;   # already safe
  $pw =~ s/([^A-Za-z0-9._~-])/sprintf('%%%02X', ord($1))/ge;
  $_ = "$key=$head$pw$tail$eol"; $done++;
}
open my $out, '>:raw', $file or die "cannot write $file"; print $out @lines; close $out;
print "encoded the password in $done line(s)\n";
