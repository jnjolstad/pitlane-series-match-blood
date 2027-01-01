import sys, os
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
import os
open(out + "valid.csv","w").write("toy_number,assortment_id,name,year,color\nFR303,,Tunnel Drifter,2022,Black\nOR401,,Apple Cart Racer,2021,Red\n=EVIL,,x,2020,y\n")
open(out + "formula.csv","w").write("toy_number,name,year,color\n,=HYPERLINK(1),2020,Red\n")
open(out + "malformed.csv","w").write('toy_number,name\n"FR303,Tunnel\n')
open(out + "nocols.csv","w").write("foo,bar\n1,2\n")
open(out + "badrows.csv","w").write("toy_number,name\nFR303,Tunnel,extra\n")
with open(out + "big.csv","w") as f:
    f.write("toy_number,name\n")
    while f.tell() < 2*1024*1024 + 10: f.write("FR303,Tunnel Drifter\n")
with open(out + "manyrows.csv","w") as f:
    f.write("toy_number,name\n")
    for i in range(20001): f.write("FR303,T\n")
open(out + "latin1.csv","wb").write(b"toy_number,name\nFR303,Tun\xffel\n")
