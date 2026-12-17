"""Shared cutting plan in 8192-square pixels (origin at upper left).
Each pattern has a turned 24px edge. Reflected pairs share cloth grain.
"""
from collections import namedtuple

N=8192
PAD=24
Piece=namedtuple("Piece","roll left top width height")
pattern={
    'yoke':     Piece('moon',0,0,4352,2304),
    'waist':    Piece('moon',4352,0,3840,1120),
    'collar':   Piece('moon',4352,1120,2512,544),
    'cuff':     Piece('moon',6864,1120,1328,544),
    'bias':     Piece('moon',4352,1664,3840,640),
    'bamboo':   Piece('moon',0,2304,2912,5888),
    'gore':     Piece('moon',2912,2304,2400,5888),
    'pleat':    Piece('moon',5312,2304,2880,5888),
    'sleeve':   Piece('cloud',0,0,3776,5000),
    'tip':      Piece('cloud',0,5000,3776,3192),
    'train':    Piece('cloud',3776,0,3008,8192),
    'ribbon':   Piece('cloud',6784,0,640,8192),
    'fillet':   Piece('cloud',7424,0,768,5248),
    'gauze':    Piece('cloud',7424,5248,768,2944),
}


def cut(piece,u,v):
    _,x,y,w,h=pattern[piece]
    return ((x+PAD+u*(w-PAD*2))/N,1-(y+PAD+(1-v)*(h-PAD*2))/N)
