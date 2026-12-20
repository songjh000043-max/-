import sys,glob
from PIL import Image
out,pat=sys.argv[1],sys.argv[2];cols=int(sys.argv[3]) if len(sys.argv)>3 else 5;W=int(sys.argv[4]) if len(sys.argv)>4 else 2400
fs=sorted(glob.glob(pat));ims=[Image.open(f) for f in fs];w=W//cols;h=int(ims[0].height*w/ims[0].width)
rows=(len(ims)+cols-1)//cols;g=Image.new('RGB',(w*cols,h*rows),'white')
for i,im in enumerate(ims):g.paste(im.convert('RGB').resize((w,h)),((i%cols)*w,(i//cols)*h))
g.save(out)
